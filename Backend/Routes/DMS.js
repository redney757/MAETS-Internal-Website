//.....................................IMPORTS..............................................//
import express from "express"; //import the express module for creating the router and handling HTTP requests
import multer from "multer"; //import the multer module for handling file uploads
import fs from "fs"; //import the fs module for interacting with the file system
import fsPromises from "fs/promises"; //import the fs/promises module for using promise-based file system methods
import path from "path"; //import the path module for working with file and directory paths
import { randomUUID } from "node:crypto";
import {
  getAllDMSFolders,
  createDMSFolder,
  createDMSDocumentRecord,
  getDMSDocumentsByFolder
} from "../Database/Queries/DMS.js"; //SEE Backend/Database/Queries/DMS.js in the README.md for details on this file
import { requirePermission } from "../Auth/requirePermission.js";
import { sql, getDatabase } from "../Core/Database/connection.js";
import { assertItemName, syncDocumentWithDB, syncFolderWithDB,
  removeOldSidecar, documentSidecarPath, moveMetadataSubtree, syncSubtreeWithDB, removeDeletedSidecar } from "../Core/DMS/metadata.js";
// create an instance of the express router to define routes for the Document Management System (DMS)
const router = express.Router();
//create a multer instance for handling file uploads, using memory storage and limiting file size to 50 MB
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 1024 * 1024 * 1024
  }
});
/**
 * @function getChangedBy(req) retrieves the username of the user who made changes to a document or folder.
 * @param {Object} req - The Express request object
 * @returns {string} The username of the user who made changes, or "SYSTEM" if not available
 * Pseudocode:
 * IF the session object exists and has a user with a username, RETURN that username
 * ELSE IF the request body has a changedBy property, RETURN that value
 * ELSE RETURN "SYSTEM"
 */
function getChangedBy(req) {
  return req.session?.user?.username || "SYSTEM";
}
/**
 * @function isInvalidFolderName(name) checks if a folder name is invalid.
 * @param {string} name - The folder name to check
 * @returns {boolean} True if the folder name is invalid, otherwise false
 * Pseudocode:
 * IF the name contains any of the following characters: / \ : * ? " < > |, RETURN true
 * ELSE IF the name is "." or "..", RETURN true
 * ELSE RETURN false
 */
function isInvalidFolderName(name) {
  return /[\/\\:*?"<>|]/.test(name) || name === "." || name === "..";
}
///.....................................ROUTES..............................................//
/**
 * @route GET /dms/folders
 * @description Retrieves all folders in the Document Management System (DMS).
 * @returns {Array} An array of folder objects
 * Pseudocode:
 * WAIT for the database connection pool to be ready
 * EXECUTE the SQL query to retrieve all folders from the DMS_Folders table
 * RETURN the array of folder objects
 */
router.get("/folders", requirePermission("dms.view"), async (req, res) => {
  try {
    const folders = await getAllDMSFolders();
    res.json(folders);
  } catch (err) {
    console.error("DMS folders load failed:", err);
    res.status(500).json({
      message: "Failed to load folders.",
      error: err.message
    });
  }
});
/**
 * @route POST /dms/folders
 * @description Creates a new folder in the Document Management System (DMS).
 * @param {string} name - The name of the folder
 * @param {number} parentId - The ID of the parent folder
 * @param {string} [createdBy] - The username of the user creating the folder
 * @returns {Object} The created folder object
 * Pseudocode:
 * VALIDATE that the folder name is provided and not empty
 * VALIDATE that the folder name does not contain invalid characters
 * CREATE the folder in the database using the provided name, parentId, and createdBy (or default to "SYSTEM")
 * RETURN the created folder object
 */
router.post("/folders", requirePermission("dms.upload"), async (req, res) => {
  try {
    const { name, parentId } = req.body;
    const folder = await createDMSFolder({
      name,
      parentId,
      createdBy: getChangedBy(req)
    });
    res.status(201).json(folder);
  } catch (err) {
    console.error("DMS folder create failed:", err);
    res.status(400).json({
      message: "Failed to create folder.",
      error: err.message
    });
  }
});
/**
 * @route PUT /dms/folders/:id
 * @description Renames a folder in the Document Management System (DMS) and updates its logical and physical paths recursively.
 * @param {number} id - The ID of the folder to rename
 * @param {string} name - The new name of the folder
 * @param {string} [changedBy] - The username of the user renaming the folder
 * @returns {Object} The updated folder object
 * Pseudocode:
 * VALIDATE that the new folder name is provided and not empty
 * VALIDATE that the new folder name does not contain invalid characters
 * RETRIEVE the folder to be renamed from the database using the provided ID
 * IF the folder does not exist, RETURN a 404 error
 * IF the folder is the root folder, RETURN a 400 error (cannot rename root)
 * RETRIEVE the parent folder from the database using the ParentId of the folder to be renamed
 * IF the parent folder does not exist, RETURN a 404 error
 * CONSTRUCT the new logical and physical paths for the folder based on the parent folder's paths and the new name
 * CHECK for duplicate folder names in the same parent folder
 * IF a duplicate exists, RETURN a 400 error
 * RENAME the physical folder on the file system using fsPromises.rename
 * UPDATE the folder's name, logical path, and physical path in the database, along with any child folders and documents that reference it
 * RETURN the updated folder object
 */
router.put("/folders/:id", requirePermission("dms.edit"), async (req, res) => {
  let renameTransaction = null;
  let physicalOld = null, physicalNew = null, fileMoved = false, databaseCommitted = false;
  try {
    const pool = await getDatabase();
    const { name } = req.body;
    const folderId = Number(req.params.id);
    const changedBy = getChangedBy(req);
    if (!name?.trim()) {
      return res.status(400).json({ message: "Folder name required." });
    }
    const cleanName = name.trim();
    if (isInvalidFolderName(cleanName)) {
      return res.status(400).json({
        message: 'Folder name cannot contain / \\ : * ? " < > |'
      });
    }
    const folderResult = await pool.request()
      .input("id", sql.Int, folderId)
      .query(`
        SELECT TOP 1 *
        FROM dbo.DMS_Folders
        WHERE Id = @id
          AND IsDeleted = 0;
      `);
    const folder = folderResult.recordset[0];
    if (!folder) {
      return res.status(404).json({ message: "Folder not found." });
    }
    if (folder.LogicalPath === "/") {
      return res.status(400).json({ message: "Root folder cannot be renamed." });
    }
    const parentResult = await pool.request()
      .input("parentId", sql.Int, folder.ParentId)
      .query(`
        SELECT TOP 1 *
        FROM dbo.DMS_Folders
        WHERE Id = @parentId
          AND IsDeleted = 0;
      `);
    const parent = parentResult.recordset[0];
    if (!parent) {
      return res.status(404).json({ message: "Parent folder not found." });
    }
    assertItemName(cleanName);
    if (cleanName === folder.Name) return res.json(folder);
    const clash = await pool.request().input('parentId',sql.Int,folder.ParentId)
      .input('name',sql.NVarChar(255),cleanName).input('id',sql.Int,folder.Id).query(`
      SELECT TOP 1 Id FROM dbo.DMS_Folders WHERE ParentId=@parentId AND LOWER(Name)=LOWER(@name) AND Id<>@id AND IsDeleted=0;
      SELECT TOP 1 Id FROM dbo.DMS_Documents WHERE FolderId=@parentId AND LOWER(OriginalName)=LOWER(@name) AND IsDeleted=0;`);
    if (clash.recordsets.some(x => x.length)) return res.status(409).json({message:'An item with this name already exists.'});
    const oldLogicalPath = folder.LogicalPath;
    const oldPhysicalPath = folder.PhysicalPath;
    const newLogicalPath =
      parent.LogicalPath === "/"
        ? `/${cleanName}`
        : `${parent.LogicalPath}/${cleanName}`;
    const newPhysicalPath = path.join(parent.PhysicalPath, cleanName);
    const duplicateResult = await pool.request()
      .input("parentId", sql.Int, folder.ParentId)
      .input("name", sql.NVarChar(255), cleanName)
      .input("folderId", sql.Int, folderId)
      .query(`
        SELECT TOP 1 Id
        FROM dbo.DMS_Folders
        WHERE ParentId = @parentId
          AND Name = @name
          AND Id <> @folderId
          AND IsDeleted = 0;
      `);
    if (duplicateResult.recordset[0]) {
      return res.status(400).json({
        message: "A folder with that name already exists in this location."
      });
    }
    if (fs.existsSync(newPhysicalPath)) {
      return res.status(409).json({message:'A physical destination already exists.'});
    }
    physicalOld = oldPhysicalPath;
    physicalNew = newPhysicalPath;
    renameTransaction = new sql.Transaction(pool);
    await renameTransaction.begin();
    await fsPromises.rename(oldPhysicalPath, newPhysicalPath);
    fileMoved = true;
    const updated = await new sql.Request(renameTransaction)
      .input("folderId", sql.Int, folderId)
      .input("cleanName", sql.NVarChar(255), cleanName)
      .input("oldLogicalPath", sql.NVarChar(1000), oldLogicalPath)
      .input("newLogicalPath", sql.NVarChar(1000), newLogicalPath)
      .input("oldPhysicalPath", sql.NVarChar(1000), oldPhysicalPath)
      .input("newPhysicalPath", sql.NVarChar(1000), newPhysicalPath)
      .input("changedBy", sql.NVarChar(255), changedBy)
      .query(`
        UPDATE dbo.DMS_Folders
        SET
          Name = CASE
            WHEN Id = @folderId THEN @cleanName
            ELSE Name
          END,
          LogicalPath = @newLogicalPath + SUBSTRING(LogicalPath, LEN(@oldLogicalPath) + 1, 1000),
          PhysicalPath = @newPhysicalPath + SUBSTRING(PhysicalPath, LEN(@oldPhysicalPath) + 1, 1000),
          UpdatedAt = SYSUTCDATETIME(),
          UpdatedBy = @changedBy
        WHERE IsDeleted = 0
          AND (
            Id = @folderId
            OR LEFT(LogicalPath, LEN(@oldLogicalPath) + 1) = @oldLogicalPath + '/'
          );
        UPDATE dbo.DMS_Documents
        SET
          FolderPath = @newLogicalPath + SUBSTRING(FolderPath, LEN(@oldLogicalPath) + 1, 1000),
          StoredPath = @newPhysicalPath + SUBSTRING(StoredPath, LEN(@oldPhysicalPath) + 1, 1000),
          UpdatedAt = SYSUTCDATETIME(),
          UpdatedBy = @changedBy
        WHERE IsDeleted = 0
          AND (
            FolderPath = @oldLogicalPath
            OR LEFT(FolderPath, LEN(@oldLogicalPath) + 1) = @oldLogicalPath + '/'
          );
        SELECT TOP 1 *
        FROM dbo.DMS_Folders
        WHERE Id = @folderId;
      `);
    await renameTransaction.commit();
    databaseCommitted = true;
    try {
      await moveMetadataSubtree(oldLogicalPath, newLogicalPath);
      await syncSubtreeWithDB(pool, newLogicalPath);
    } catch (metadataError) {
      console.error('CRITICAL: folder rename metadata sync failed, run metadata reconciliation', metadataError);
      return res.status(503).json({message:'Folder renamed but metadata reconciliation is required.'});
    }
    res.json(updated.recordset[0]);
  } catch (err) {
    if (renameTransaction && !databaseCommitted) {
      try { await renameTransaction.rollback(); } catch { /* already closed */ }
    }
    if (fileMoved && !databaseCommitted) {
      try { await fsPromises.rename(physicalNew, physicalOld); }
      catch (undoError) { console.error('CRITICAL: folder rename filesystem rollback failed',undoError); }
    }
    console.error("Recursive folder rename failed:", err);
    res.status(500).json({
      message: "Folder rename failed.",
      error: err.message
    });
  }
});
/**
 * @route DELETE /dms/folders/:id
 * @description Deletes a folder in the Document Management System (DMS) and moves it to the recycle bin.
 * @param {number} id - The ID of the folder to delete
 * @param {string} [deletedBy] - The username of the user deleting the folder
 * @returns {Object} A message indicating the folder has been moved to the recycle bin
 * Pseudocode:
 * RETRIEVE the folder to be deleted from the database using the provided ID
 * IF the folder does not exist, RETURN a 404 error
 * IF the folder is the root folder, RETURN a 400 error (cannot delete root)
 * UPDATE the folder and its child folders and documents in the database to mark them as deleted, set the deleted timestamp, and record who deleted them
 * RETURN a message indicating the folder has been moved to the recycle bin
 */
router.delete("/folders/:id", requirePermission("dms.delete"), async (req, res) => {
  try {
    const pool = await getDatabase();
    const folderId = Number(req.params.id);
    const deletedBy = getChangedBy(req);
    const deletedAt = new Date();
    const folderResult = await pool.request()
      .input("id", sql.Int, folderId)
      .query(`
        SELECT TOP 1 *
        FROM dbo.DMS_Folders
        WHERE Id = @id
          AND IsDeleted = 0;
      `);
    const folder = folderResult.recordset[0];
    if (!folder) {
      return res.status(404).json({ message: "Folder not found." });
    }

    if (folder.LogicalPath === "/") {
      return res.status(400).json({ message: "Root folder cannot be deleted." });
    }
    await pool.request()
      .input("id", sql.Int, folderId)
      .input("logicalPath", sql.NVarChar(1000), folder.LogicalPath)
      .input("deletedBy", sql.NVarChar(255), deletedBy)
      .input("deletedAt",sql.DateTime2(7),deletedAt)
      .query(`
        UPDATE dbo.DMS_Folders
        SET
          IsDeleted = 1,
          DeletedAt = @deletedAt,
          DeletedBy = @deletedBy,
          OriginalLogicalPath = LogicalPath,
          OriginalPhysicalPath = PhysicalPath,
          UpdatedAt = SYSUTCDATETIME(),
          UpdatedBy = @deletedBy
        WHERE IsDeleted = 0
          AND (
            Id = @id
            OR LEFT(LogicalPath,LEN(@logicalPath)+1)=@logicalPath+'/'
          );
        UPDATE dbo.DMS_Documents
        SET
          IsDeleted = 1,
          DeletedAt = @deletedAt,
          DeletedBy = @deletedBy,
          OriginalLogicalPath = FolderPath + '/' + OriginalName,
          OriginalPhysicalPath = StoredPath,
          UpdatedAt = SYSUTCDATETIME(),
          UpdatedBy = @deletedBy
        WHERE IsDeleted = 0
          AND (
            FolderPath = @logicalPath
            OR LEFT(FolderPath,LEN(@logicalPath)+1)=@logicalPath+'/'
          );
      `);
    try {
      const removedFolders = (await pool.request()
        .input('logicalPath',sql.NVarChar(1000),folder.LogicalPath)
        .query(`SELECT * FROM dbo.DMS_Folders WHERE IsDeleted=1 AND (LogicalPath=@logicalPath OR LEFT(LogicalPath,LEN(@logicalPath)+1)=@logicalPath+'/')`)).recordset;
      const removedDocuments = (await pool.request()
        .input('logicalPath',sql.NVarChar(1000),folder.LogicalPath)
        .query(`SELECT * FROM dbo.DMS_Documents WHERE IsDeleted=1 AND (FolderPath=@logicalPath OR LEFT(FolderPath,LEN(@logicalPath)+1)=@logicalPath+'/')`)).recordset;
      for (const f of removedFolders) await syncFolderWithDB(pool,f);
      for (const d of removedDocuments) await syncDocumentWithDB(pool,d);
    } catch(error) { console.error('CRITICAL: deleted folder metadata out of sync',error);
      return res.status(503).json({message:'Folder deleted; metadata reconciliation required.'}); }
    res.json({ message: "Folder moved to recycle bin." });
  } catch (err) {
    console.error("Folder delete failed:", err);
    res.status(500).json({
      message: "Folder delete failed.",
      error: err.message
    });
  }
});
/**
 * @route POST /dms/documents/upload
 * @description Uploads a document to the Document Management System (DMS) and creates a record in the database.
 * @param {Object} req - The Express request object containing the uploaded file and folderId
 * @param {Object} res - The Express response object used to send the response
 * @returns {Object} The created document object
 * Pseudocode:
 * EXTRACT the folderId from the request body
 * GET the username of the user uploading the document
 * CREATE a new document record in the database using the uploaded file, folderId, and createdBy
 * WRITE the uploaded file buffer to the specified stored path on the server
 * RETURN the created document object with a 201 status code
 */
router.post("/documents/upload", requirePermission("dms.upload"), upload.single("file"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: "Choose a document file to upload." });
    const { folderId } = req.body;
    if (!Number.isSafeInteger(Number(folderId)) || Number(folderId) <= 0) {
      return res.status(400).json({ message: "Choose a valid destination folder." });
    }
    const createdBy = getChangedBy(req);
    const { document, storedPath } = await createDMSDocumentRecord({
      file: req.file,
      folderId,
      createdBy
    });
    const pool = await getDatabase();
    let written = false;
    try {
      await fsPromises.writeFile(storedPath, req.file.buffer, { flag:'wx' });
      written = true;
      await syncDocumentWithDB(pool, document);
    } catch (uploadError) {
      await pool.request().input('id',sql.Int,document.Id)
        .query('DELETE FROM dbo.DMS_Documents WHERE Id=@id').catch(e => console.error('CRITICAL: could not rollback failed upload',e));
      if (written) await fsPromises.rm(storedPath,{force:true}).catch(e => console.error('CRITICAL: could not remove failed upload',e));
      throw uploadError;
    }
    res.status(201).json(document);
  } catch (err) {
    console.error("DMS document upload failed:", err);
    const duplicate = /already exists|duplicate|unique|collision/i.test(err.message || "");
    res.status(duplicate ? 409 : 400).json({
      message: duplicate ? "A document or folder with that name already exists." : "Failed to upload document.",
      error: err.message
    });
  }
});
/**
 * @route GET /dms/folders/:folderId/documents
 * @description Retrieves all documents within a specific folder in the Document Management System (DMS).
 * @param {Object} req - The Express request object containing the folderId
 * @param {Object} res - The Express response object used to send the response
 * @returns {Object[]} An array of document objects within the specified folder
 * Pseudocode:
 * EXTRACT the folderId from the request parameters
 * RETRIEVE all documents from the database that belong to the specified folderId
 * RETURN the array of documents
 */ 
router.get("/folders/:folderId/documents", requirePermission("dms.view"), async (req, res) => {
  try {
    const documents = await getDMSDocumentsByFolder(req.params.folderId);
    res.json(documents);
  } catch (err) {
    console.error("DMS documents load failed:", err);
    res.status(500).json({
      message: "Failed to load documents.",
      error: err.message
    });
  }
});
/**
 * @route GET /dms/documents/search
 * @description Searches for documents in the Document Management System (DMS) based on a query string.
 * @param {Object} req - The Express request object containing the search query
 * @param {Object} res - The Express response object used to send the response
 * @returns {Object[]} An array of document objects that match the search query
 * Pseudocode:
 * EXTRACT the search query from the request query parameters
 * IF the search query is empty, RETURN an empty array
 * EXECUTE a SQL query to search for documents in the database that match the search query in various fields (OriginalName, FolderPath, Author, MimeType, Extension, CreatedBy, UpdatedBy)
 * RETURN the array of matching documents ordered by CreatedAt in descending order
 */ 
router.get("/documents/search", requirePermission("dms.view"), async (req, res) => {
  try {
    const pool = await getDatabase();
    const q = req.query.q?.trim();
    if (!q) {
      return res.json([]);
    }
    const result = await pool.request()
      .input("search", sql.NVarChar(255), `%${q}%`)
      .query(`
        SELECT
          Id,
          DocumentUuid,
          FolderId,
          OriginalName,
          StoredName,
          StoredPath,
          FolderPath,
          MimeType,
          Extension,
          SizeBytes,
          Author,
          VersionNumber,
          CreatedAt,
          UpdatedAt,
          CreatedBy,
          UpdatedBy
        FROM dbo.DMS_Documents
        WHERE IsDeleted = 0
          AND (
            OriginalName LIKE @search
            OR FolderPath LIKE @search
            OR Author LIKE @search
            OR MimeType LIKE @search
            OR Extension LIKE @search
            OR CreatedBy LIKE @search
            OR UpdatedBy LIKE @search
          )
        ORDER BY OriginalName ASC, Id ASC;
      `);
    res.json(result.recordset || []);
  } catch (err) {
    console.error("DMS search failed:", err);
    res.status(500).json({
      message: "Search failed.",
      error: err.message
    });
  }
});
/**
 * @route GET /dms/documents/:id/preview
 * @description Retrieves a document for preview in the Document Management System (DMS).
 * @param {Object} req - The Express request object containing the document ID
 * @param {Object} res - The Express response object used to send the response
 * @returns {Stream} A stream of the document file for preview
 * Pseudocode:
 * EXTRACT the document ID from the request parameters
 * RETRIEVE the document from the database using the provided ID
 * IF the document does not exist, RETURN a 404 error
 * IF the stored file does not exist on the server, RETURN a 404 error
 * SET the appropriate Content-Type and Content-Disposition headers for preview
 * CREATE a read stream for the stored file and pipe it to the response
 */
router.get("/documents/:id/preview", requirePermission("dms.view"), async (req, res) => {
  try {
    const pool = await getDatabase();
    const result = await pool.request()
      .input("id", sql.Int, Number(req.params.id))
      .query(`
        SELECT TOP 1
          StoredPath,
          MimeType
        FROM dbo.DMS_Documents
        WHERE Id = @id
          AND IsDeleted = 0;
      `);
    const doc = result.recordset[0];
    if (!doc) {
      return res.status(404).json({ message: "Document not found." });
    }
    if (!fs.existsSync(doc.StoredPath)) {
      return res.status(404).json({ message: "File missing on server." });
    }
    res.setHeader("Content-Type", doc.MimeType || "application/octet-stream");
    res.setHeader("Content-Disposition", "inline");
    const stream = fs.createReadStream(doc.StoredPath);
    stream.pipe(res);
  } catch (err) {
    console.error("Preview failed:", err);
    res.status(500).json({ message: "Preview failed." });
  }
});
/**
 * @route GET /dms/documents/:id/download
 * @description Downloads a document from the Document Management System (DMS).
 * @param {Object} req - The Express request object containing the document ID
 * @param {Object} res - The Express response object used to send the response
 * @returns {Stream} A stream of the document file for download
 * Pseudocode:
 * EXTRACT the document ID from the request parameters
 * RETRIEVE the document from the database using the provided ID
 * IF the document does not exist, RETURN a 404 error
 * IF the stored file does not exist on the server, RETURN a 404 error
 * USE res.download to send the file for download with the original name
 */
router.get("/documents/:id/download", requirePermission("dms.view"), async (req, res) => {
  try {
    const pool = await getDatabase();
    const result = await pool.request()
      .input("id", sql.Int, Number(req.params.id))
      .query(`
        SELECT TOP 1
          OriginalName,
          StoredPath
        FROM dbo.DMS_Documents
        WHERE Id = @id
          AND IsDeleted = 0;
      `);
    const doc = result.recordset[0];
    if (!doc) {
      return res.status(404).json({ message: "Document not found." });
    }
    if (!fs.existsSync(doc.StoredPath)) {
      return res.status(404).json({ message: "File missing on server." });
    }
    res.download(doc.StoredPath, doc.OriginalName);
  } catch (err) {
    console.error("Download failed:", err);
    res.status(500).json({ message: "Download failed." });
  }
});
/**
 * @route PUT /dms/documents/:id
 * @description Updates the metadata of a document in the Document Management System (DMS). 
 * @param {Object} req - The Express request object containing the document ID and updated metadata
 * @param {Object} res - The Express response object used to send the response
 * @returns {Object} The updated document object
 * Pseudocode:
 * EXTRACT the document ID from the request parameters
 * EXTRACT the updated metadata (originalName, author) from the request body
 * GET the username of the user making the changes
 * VALIDATE that the originalName is provided and not empty
 * UPDATE the document record in the database with the new metadata and updatedBy information
 * IF the document does not exist, RETURN a 404 error
 * RETURN the updated document object
 */
router.put("/documents/:id", requirePermission("dms.edit"), async (req, res) => {
  try {
    const pool = await getDatabase();
    const { originalName, author } = req.body;
    const changedBy = getChangedBy(req);
    if (!originalName?.trim()) {
      return res.status(400).json({ message: "Document name is required." });
    }
    const oldDoc = (await pool.request().input('id',sql.Int,Number(req.params.id))
      .query('SELECT TOP 1 * FROM dbo.DMS_Documents WHERE Id=@id AND IsDeleted=0')).recordset[0];
    if (!oldDoc) return res.status(404).json({message:'Document not found.'});
    assertItemName(originalName.trim());
    if (path.extname(originalName.trim()).toLowerCase() !== path.extname(oldDoc.OriginalName).toLowerCase())
      return res.status(400).json({message:'Changing the document extension is not supported by Rename. Replace the file instead.'});
    const dup = await pool.request().input('folderId',sql.Int,oldDoc.FolderId)
      .input('id',sql.Int,oldDoc.Id).input('name',sql.NVarChar(255),originalName.trim()).query(`
      SELECT TOP 1 Id FROM dbo.DMS_Documents WHERE FolderId=@folderId AND LOWER(OriginalName)=LOWER(@name) AND Id<>@id AND IsDeleted=0;
      SELECT TOP 1 Id FROM dbo.DMS_Folders WHERE ParentId=@folderId AND LOWER(Name)=LOWER(@name) AND IsDeleted=0;`);
    if (dup.recordsets.some(rows => rows.length)) return res.status(409).json({message:'An item with this name already exists.'});
    const oldSidecar = documentSidecarPath(oldDoc);
    const result = await pool.request()
      .input("id", sql.Int, Number(req.params.id))
      .input("name", sql.NVarChar(255), originalName.trim())
      .input("author", sql.NVarChar(255), author?.trim() || null)
      .input("changedBy", sql.NVarChar(255), changedBy)
      .query(`
        UPDATE dbo.DMS_Documents
        SET
          OriginalName = @name,
          Author = @author,
          UpdatedAt = SYSUTCDATETIME(),
          UpdatedBy = @changedBy
        OUTPUT INSERTED.*
        WHERE Id = @id
          AND IsDeleted = 0;
      `);
    const doc = result.recordset[0];
    if (!doc) {
      return res.status(404).json({ message: "Document not found." });
    }
    await syncDocumentWithDB(pool, doc);
    await removeOldSidecar(oldSidecar, documentSidecarPath(doc));
    res.json(doc);
  } catch (err) {
    console.error("Document update failed:", err);
    res.status(500).json({
      message: "Document update failed.",
      error: err.message
    });
  }
});
/**
 * @route DELETE /dms/documents/:id
 * @description Deletes a document in the Document Management System (DMS) and moves it to the recycle bin.
 * @param {Object} req - The Express request object containing the document ID
 * @param {Object} res - The Express response object used to send the response
 * @returns {Object} A message indicating the document has been moved to the recycle bin and the deleted document object
 * Pseudocode:
 * EXTRACT the document ID from the request parameters
 * GET the username of the user deleting the document
 * UPDATE the document record in the database to mark it as deleted, set the deleted timestamp, and record who deleted it
 * IF the document does not exist, RETURN a 404 error
 * RETURN a message indicating the document has been moved to the recycle bin and the deleted document object
 */
router.delete("/documents/:id", requirePermission("dms.delete"), async (req, res) => {
  try {
    const pool = await getDatabase();
    const deletedBy = getChangedBy(req);
    const result = await pool.request()
      .input("id", sql.Int, Number(req.params.id))
      .input("deletedBy", sql.NVarChar(255), deletedBy)
      .query(`
        UPDATE dbo.DMS_Documents
        SET
          IsDeleted = 1,
          DeletedAt = SYSUTCDATETIME(),
          DeletedBy = @deletedBy,
          OriginalLogicalPath = FolderPath + '/' + OriginalName,
          OriginalPhysicalPath = StoredPath,
          UpdatedAt = SYSUTCDATETIME(),
          UpdatedBy = @deletedBy
        OUTPUT INSERTED.*
        WHERE Id = @id
          AND IsDeleted = 0;
      `);
    const doc = result.recordset[0];
    if (!doc) {
      return res.status(404).json({ message: "Document not found." });
    }
    try { await syncDocumentWithDB(pool, doc); }
    catch(error) { console.error('CRITICAL: deleted document metadata out of sync',error);
      return res.status(503).json({message:'Document deleted; metadata reconciliation required.'}); }
    res.json({ message: "Document moved to recycle bin.", document: doc });
  } catch (err) {
    console.error("Document delete failed:", err);
    res.status(500).json({
      message: "Document delete failed.",
      error: err.message
    });
  }
});
/**
 * @route POST /dms/documents/:id/replace
 * @description Replaces an existing document in the Document Management System (DMS) with a new file.
 * @param {Object} req - The Express request object containing the document ID and the new file
 * @param {Object} res - The Express response object used to send the response
 * @returns {Object} The updated document object
 * Pseudocode:
 * EXTRACT the document ID from the request parameters
 * GET the username of the user replacing the document
 * VALIDATE that a new file is provided in the request
 * RETRIEVE the existing document from the database using the provided ID
 * IF the document does not exist, RETURN a 404 error
 * WRITE the new file buffer to the stored path of the existing document on the server
 * UPDATE the document record in the database with the new file size, MIME type, updated timestamp, and updatedBy information, and increment the version number
 * RETURN the updated document object
 */
router.post("/documents/:id/replace", requirePermission("dms.edit"), upload.single("file"), async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Replacement file required.' });
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({message:'Invalid document ID.'});
  const newName = req.file.originalname;
  try { assertItemName(newName); }
  catch(e) { return res.status(400).json({ message:e.message }); }
  // Restrict to the same formats accepted by DMS uploads.
  const extMime = { '.pdf':['application/pdf'], '.doc':['application/msword'],
    '.docx':['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    '.xls':['application/vnd.ms-excel'],
    '.xlsx':['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
    '.txt':['text/plain'] };
  const extension = path.extname(newName).toLowerCase();
  if (!extMime[extension]?.includes(req.file.mimetype)) {
    return res.status(400).json({message:'Unsupported replacement file type or extension/MIME mismatch.'});
  }
  const pool = await getDatabase();
  const transaction = new sql.Transaction(pool);
  let backup = null, temp = null, newStoredPath = null, oldPath = null;
  let newWritten = false, oldRenamed = false, committed = false, begun = false;
  try {
    await transaction.begin(); begun = true;
    const doc = (await new sql.Request(transaction).input('id',sql.Int,id)
      .query('SELECT TOP 1 * FROM dbo.DMS_Documents WITH (UPDLOCK,HOLDLOCK) WHERE Id=@id AND IsDeleted=0')).recordset[0];
    if (!doc) { await transaction.rollback(); begun=false; return res.status(404).json({message:'Document not found.'}); }
    const collision = await new sql.Request(transaction)
      .input('folderId',sql.Int,doc.FolderId).input('id',sql.Int,id)
      .input('name',sql.NVarChar(255),newName).query(`
      SELECT TOP 1 Id FROM dbo.DMS_Documents WITH (UPDLOCK,HOLDLOCK)
        WHERE FolderId=@folderId AND LOWER(OriginalName)=LOWER(@name) AND Id<>@id AND IsDeleted=0;
      SELECT TOP 1 Id FROM dbo.DMS_Folders WITH (UPDLOCK,HOLDLOCK)
        WHERE ParentId=@folderId AND LOWER(Name)=LOWER(@name) AND IsDeleted=0;`);
    if (collision.recordsets.some(rows=>rows.length)) {
      await transaction.rollback(); begun=false;
      return res.status(409).json({message:'A file or folder with the replacement name already exists here.'});
    }
    oldPath = doc.StoredPath;
    const oldExt = path.extname(doc.StoredName).toLowerCase();
    const newStoredName = extension === oldExt ? doc.StoredName : `${randomUUID()}${extension}`;
    newStoredPath = path.join(path.dirname(oldPath), newStoredName);
    if (newStoredPath !== oldPath && fs.existsSync(newStoredPath)) throw new Error('Replacement storage name collision.');
    const versions = path.join('/home/admin/MAETS-DMS/storage/versions', String(doc.DocumentUuid));
    await fsPromises.mkdir(versions,{recursive:true});
    const oldVersion = Math.max(1, Number(doc.VersionNumber||1));
    backup = path.join(versions, `version-${oldVersion}${oldExt}`);
    if (fs.existsSync(backup)) throw new Error('Previous version snapshot already exists; refusing overwrite.');
    await fsPromises.copyFile(oldPath,backup,fs.constants.COPYFILE_EXCL);
    // Previous revision filename/content identity is retained separately for recovery.
    const versionInfo = path.join(versions, `version-${oldVersion}.json`);
    await fsPromises.writeFile(versionInfo, JSON.stringify({
      documentUuid: doc.DocumentUuid, version:oldVersion,
      originalName:doc.OriginalName, storedName:doc.StoredName,
      mimeType:doc.MimeType, sizeBytes:Number(doc.SizeBytes),
      archivedFile:path.basename(backup), replacedAt:new Date().toISOString()
    },null,2)+'\n',{flag:'wx',mode:0o640});
    temp = path.join(path.dirname(oldPath), `.${randomUUID()}.replace-tmp`);
    await fsPromises.writeFile(temp, req.file.buffer, { flag:'wx',mode:0o640 });
    await fsPromises.rename(temp,newStoredPath);
    temp = null; newWritten = true;
    // If extension stayed identical, oldPath is now overwritten. The snapshot provides rollback.
    if (newStoredPath !== oldPath) {
      // Keep the old physical file until the SQL commit succeeds.
      oldRenamed = true;
    }
    const updated = (await new sql.Request(transaction)
      .input('id',sql.Int,id).input('name',sql.NVarChar(255),newName)
      .input('storedName',sql.NVarChar(255),newStoredName)
      .input('storedPath',sql.NVarChar(1000),newStoredPath)
      .input('ext',sql.NVarChar(20),extension)
      .input('size',sql.BigInt,req.file.size)
      .input('mime',sql.NVarChar(150),req.file.mimetype)
      .input('by',sql.NVarChar(255),getChangedBy(req)).query(`
      UPDATE dbo.DMS_Documents SET OriginalName=@name, StoredName=@storedName,
        StoredPath=@storedPath, Extension=@ext, SizeBytes=@size, MimeType=@mime,
        UpdatedAt=SYSUTCDATETIME(),UpdatedBy=@by,
        VersionNumber=ISNULL(VersionNumber,1)+1 OUTPUT INSERTED.*
      WHERE Id=@id AND IsDeleted=0;`)).recordset[0];
    await transaction.commit(); committed = true; begun = false;
    if (oldRenamed) {
      try { await fsPromises.rm(oldPath, {force:true}); }
      catch(e) { console.error('WARNING: old replacement content retained at previous storage path',e); }
    }
    try {
      await syncDocumentWithDB(pool,updated);
      await removeOldSidecar(documentSidecarPath(doc),documentSidecarPath(updated));
    } catch(e) {
      console.error('CRITICAL: replacement committed, metadata needs reconciliation',e);
      return res.status(503).json({message:'Replacement saved; metadata reconciliation required.'});
    }
    res.json(updated);
  } catch(error) {
    if (begun) { try { await transaction.rollback(); } catch {} }
    if (!committed && backup && oldPath) {
      try { await fsPromises.copyFile(backup,oldPath); }
      catch(e) { console.error('CRITICAL: replacement rollback failed',e); }
      if (newWritten && newStoredPath !== oldPath) await fsPromises.rm(newStoredPath,{force:true}).catch(()=>{});
    }
    if (temp) await fsPromises.rm(temp,{force:true}).catch(()=>{});
    console.error('DMS replacement failed:',error);
    res.status(500).json({message:'Replacement failed. Prior content retained for recovery.'});
  }
});

// Recycle bin is a filtered view of soft-deleted SQL records; files remain in UUID storage.
router.get('/recycle', requirePermission('dms.delete'), async (req,res) => {
  try {
    const pool=await getDatabase();
    const folders=(await pool.request().query(`SELECT Id,Name,ParentId,LogicalPath,DeletedAt,DeletedBy
      FROM dbo.DMS_Folders WHERE IsDeleted=1 ORDER BY DeletedAt DESC`)).recordset;
    const docs=(await pool.request().query(`SELECT Id,OriginalName,FolderId,FolderPath,DeletedAt,DeletedBy
      FROM dbo.DMS_Documents WHERE IsDeleted=1 ORDER BY DeletedAt DESC`)).recordset;
    res.json({folders,documents:docs});
  } catch(e) { console.error('Recycle bin load failed',e); res.status(500).json({message:'Could not load recycle bin.'}); }
});

router.post('/recycle/documents/:id/restore', requirePermission('dms.delete'), async(req,res)=>{
  const id=Number(req.params.id);
  if (!Number.isSafeInteger(id)||id<=0) return res.status(400).json({message:'Invalid document ID.'});
  const pool=await getDatabase(); const t=new sql.Transaction(pool); let begun=false, committed=false;
  try {
    await t.begin();begun=true;
    const doc=(await new sql.Request(t).input('id',sql.Int,id).query(`SELECT TOP 1 * FROM dbo.DMS_Documents WITH (UPDLOCK,HOLDLOCK) WHERE Id=@id AND IsDeleted=1`)).recordset[0];
    if(!doc){await t.rollback();return res.status(404).json({message:'Deleted document not found.'});}
    const parent=(await new sql.Request(t).input('id',sql.Int,doc.FolderId).query('SELECT TOP 1 * FROM dbo.DMS_Folders WHERE Id=@id AND IsDeleted=0')).recordset[0];
    if(!parent){await t.rollback();return res.status(409).json({message:'Original folder is deleted or unavailable. Restore its folder first.'});}
    const existing=(await new sql.Request(t).input('id',sql.Int,id).input('folder',sql.Int,doc.FolderId)
      .input('name',sql.NVarChar(255),doc.OriginalName).query(`
        SELECT TOP 1 Id FROM dbo.DMS_Documents WITH (UPDLOCK,HOLDLOCK) WHERE FolderId=@folder AND Id<>@id AND IsDeleted=0 AND LOWER(OriginalName)=LOWER(@name);
        SELECT TOP 1 Id FROM dbo.DMS_Folders WITH (UPDLOCK,HOLDLOCK) WHERE ParentId=@folder AND IsDeleted=0 AND LOWER(Name)=LOWER(@name);`));
    if(existing.recordsets.some(r=>r.length)){await t.rollback();return res.status(409).json({message:'A file or folder with that name already exists. Rename or move it before restoring.'});}
    await fsPromises.access(doc.StoredPath);
    const restored=(await new sql.Request(t).input('id',sql.Int,id).input('by',sql.NVarChar(255),getChangedBy(req))
      .query(`UPDATE dbo.DMS_Documents SET IsDeleted=0, DeletedAt=NULL, DeletedBy=NULL,
      UpdatedAt=SYSUTCDATETIME(),UpdatedBy=@by OUTPUT INSERTED.* WHERE Id=@id AND IsDeleted=1`)).recordset[0];
    await t.commit();committed=true;begun=false;
    try { await syncDocumentWithDB(pool,restored); await removeDeletedSidecar(restored.DocumentUuid); }
    catch(e) { console.error('CRITICAL: restored document metadata sync failed',e);return res.status(503).json({message:'Document restored; metadata reconciliation required.'}); }
    res.json(restored);
  } catch(e) { if(begun)try{await t.rollback()}catch{};console.error('Document restore failed',e);
    res.status(500).json({message: committed ? 'Document restored; metadata reconciliation required.' : 'Could not restore document.'}); }
});

router.post('/recycle/folders/:id/restore', requirePermission('dms.delete'), async(req,res)=>{
  const id=Number(req.params.id);
  if (!Number.isSafeInteger(id)||id<=0)return res.status(400).json({message:'Invalid folder ID.'});
  const pool=await getDatabase();const t=new sql.Transaction(pool);let begun=false;
  try {
    await t.begin();begun=true;
    const folder=(await new sql.Request(t).input('id',sql.Int,id).query('SELECT TOP 1 * FROM dbo.DMS_Folders WITH (UPDLOCK,HOLDLOCK) WHERE Id=@id AND IsDeleted=1')).recordset[0];
    if(!folder){await t.rollback();return res.status(404).json({message:'Deleted folder not found.'});}
    const parent=(await new sql.Request(t).input('id',sql.Int,folder.ParentId).query('SELECT TOP 1 * FROM dbo.DMS_Folders WHERE Id=@id AND IsDeleted=0')).recordset[0];
    if(!parent){await t.rollback();return res.status(409).json({message:'Restore the parent folder first.'});}
    const collision=(await new sql.Request(t).input('parent',sql.Int,folder.ParentId).input('name',sql.NVarChar(255),folder.Name).query(`
      SELECT TOP 1 Id FROM dbo.DMS_Folders WITH (UPDLOCK,HOLDLOCK) WHERE ParentId=@parent AND LOWER(Name)=LOWER(@name) AND IsDeleted=0;
      SELECT TOP 1 Id FROM dbo.DMS_Documents WITH (UPDLOCK,HOLDLOCK) WHERE FolderId=@parent AND LOWER(OriginalName)=LOWER(@name) AND IsDeleted=0;`));
    if(collision.recordsets.some(r=>r.length)){await t.rollback();return res.status(409).json({message:'An active item has the same name. Rename or move it before restoring.'});}
    // Reject conflicts against all active paths in a subtree (if another folder was created after deletion).
    const collisions=(await new sql.Request(t).input('p',sql.NVarChar(1000),folder.LogicalPath).query(`
      SELECT TOP 1 Id FROM dbo.DMS_Folders WHERE IsDeleted=0 AND (LogicalPath=@p OR LEFT(LogicalPath,LEN(@p)+1)=@p+'/');
      SELECT TOP 1 Id FROM dbo.DMS_Documents WHERE IsDeleted=0 AND (FolderPath=@p OR LEFT(FolderPath,LEN(@p)+1)=@p+'/');`));
    if(collisions.recordsets.some(r=>r.length)){await t.rollback();return res.status(409).json({message:'An active item conflicts with the original folder tree.'});}
    await fsPromises.access(folder.PhysicalPath);
    await new sql.Request(t).input('p',sql.NVarChar(1000),folder.LogicalPath)
      .input('by',sql.NVarChar(255),getChangedBy(req))
      .input('deletedAt',sql.DateTime2(7),folder.DeletedAt).query(`
      UPDATE dbo.DMS_Folders SET IsDeleted=0,DeletedAt=NULL,DeletedBy=NULL,UpdatedAt=SYSUTCDATETIME(),UpdatedBy=@by
      WHERE IsDeleted=1 AND DeletedAt=@deletedAt AND (LogicalPath=@p OR LEFT(LogicalPath,LEN(@p)+1)=@p+'/');
      UPDATE dbo.DMS_Documents SET IsDeleted=0,DeletedAt=NULL,DeletedBy=NULL,UpdatedAt=SYSUTCDATETIME(),UpdatedBy=@by
      WHERE IsDeleted=1 AND DeletedAt=@deletedAt AND (FolderPath=@p OR LEFT(FolderPath,LEN(@p)+1)=@p+'/');`);
    await t.commit();begun=false;
    try {
      const fsRows=(await pool.request().input('p',sql.NVarChar(1000),folder.LogicalPath).query(`SELECT * FROM dbo.DMS_Folders WHERE IsDeleted=0 AND (LogicalPath=@p OR LEFT(LogicalPath,LEN(@p)+1)=@p+'/')`)).recordset;
      const dRows=(await pool.request().input('p',sql.NVarChar(1000),folder.LogicalPath).query(`SELECT * FROM dbo.DMS_Documents WHERE IsDeleted=0 AND (FolderPath=@p OR LEFT(FolderPath,LEN(@p)+1)=@p+'/')`)).recordset;
      for(const f of fsRows){await syncFolderWithDB(pool,f);await removeDeletedSidecar(f.FolderUuid);}
      for(const d of dRows){await syncDocumentWithDB(pool,d);await removeDeletedSidecar(d.DocumentUuid);}
    } catch(e){console.error('CRITICAL: restored folder metadata sync failed',e);return res.status(503).json({message:'Folder restored; metadata reconciliation required.'});}
    res.json({message:'Folder and contents restored.'});
  }catch(e){if(begun)try{await t.rollback()}catch{};console.error('Folder restore failed',e);res.status(500).json({message:'Could not restore folder.'});}
});

// Move a file into another existing folder. Update SQL only after the physical move succeeds.
router.put("/documents/:id/move", requirePermission("dms.edit"), async (req, res) => {
  const id = Number(req.params.id);
  const destinationId = Number(req.body?.destinationFolderId);
  if (!Number.isSafeInteger(id) || id <= 0 || !Number.isSafeInteger(destinationId) || destinationId <= 0) {
    return res.status(400).json({ message: "Valid document and destination folder IDs are required." });
  }
  const pool = await getDatabase();
  let fromPath, toPath, moved = false;
  const transaction = new sql.Transaction(pool);
  try {
    await transaction.begin();
    const request = new sql.Request(transaction);
    const documents = await request.input("id", sql.Int, id).query(`
      SELECT TOP 1 * FROM dbo.DMS_Documents WITH (UPDLOCK, HOLDLOCK)
      WHERE Id=@id AND IsDeleted=0;
    `);
    const doc = documents.recordset[0];
    if (!doc) { await transaction.rollback(); return res.status(404).json({ message: "Document not found." }); }
    const destination = (await new sql.Request(transaction)
      .input("destinationId", sql.Int, destinationId).query(`
        SELECT TOP 1 * FROM dbo.DMS_Folders WITH (UPDLOCK, HOLDLOCK)
        WHERE Id=@destinationId AND IsDeleted=0;
      `)).recordset[0];
    if (!destination) { await transaction.rollback(); return res.status(404).json({ message: "Destination folder not found." }); }
    if (doc.FolderId === destination.Id) {
      await transaction.rollback();
      return res.status(400).json({ message: "Document is already in this folder." });
    }
    const duplicate = await new sql.Request(transaction)
      .input('folderId',sql.Int,destination.Id).input('name',sql.NVarChar(255),doc.OriginalName).query(`
      SELECT TOP 1 Id FROM dbo.DMS_Documents WITH (UPDLOCK,HOLDLOCK)
       WHERE FolderId=@folderId AND LOWER(OriginalName)=LOWER(@name) AND IsDeleted=0;
      SELECT TOP 1 Id FROM dbo.DMS_Folders WITH (UPDLOCK,HOLDLOCK)
       WHERE ParentId=@folderId AND LOWER(Name)=LOWER(@name) AND IsDeleted=0;`);
    if (duplicate.recordsets.some(x=>x.length)) {
      await transaction.rollback(); return res.status(409).json({message:'An item with the same name already exists in the destination.'});
    }
    const oldSidecar = documentSidecarPath(doc);
    fromPath = doc.StoredPath;
    toPath = path.join(destination.PhysicalPath, doc.StoredName);
    await fsPromises.access(destination.PhysicalPath);
    if (fs.existsSync(toPath)) {
      await transaction.rollback();
      return res.status(409).json({ message: "A stored file already exists at the destination." });
    }
    await fsPromises.rename(fromPath, toPath);
    moved = true;
    const updated = await new sql.Request(transaction)
      .input("id", sql.Int, id)
      .input("folderId", sql.Int, destination.Id)
      .input("folderPath", sql.NVarChar(1000), destination.LogicalPath)
      .input("storedPath", sql.NVarChar(1000), toPath)
      .input("by", sql.NVarChar(255), getChangedBy(req))
      .query(`UPDATE dbo.DMS_Documents SET FolderId=@folderId, FolderPath=@folderPath,
        StoredPath=@storedPath, UpdatedAt=SYSUTCDATETIME(), UpdatedBy=@by
        OUTPUT INSERTED.* WHERE Id=@id AND IsDeleted=0;`);
    await transaction.commit();
    // Metadata is regenerated from authoritative SQL after commit.
    try {
      await syncDocumentWithDB(pool, updated.recordset[0]);
      await removeOldSidecar(oldSidecar, documentSidecarPath(updated.recordset[0]));
    } catch (metadataError) {
      console.error('CRITICAL: document move sidecar sync failed, reconcile metadata', metadataError);
      return res.status(503).json({message:'Document moved, metadata reconciliation required.'});
    }
    res.json(updated.recordset[0]);
  } catch (error) {
    try { await transaction.rollback(); } catch { /* transaction already closed */ }
    if (moved) {
      try { await fsPromises.rename(toPath, fromPath); }
      catch (revertError) { console.error("CRITICAL: document move rollback failed", { fromPath, toPath, revertError }); }
    }
    console.error("DMS document move failed:", error);
    res.status(500).json({ message: "Could not move document.", error: error.message });
  }
});

// Move a folder and its subtree, including every descendant's physical and logical paths.
router.put("/folders/:id/move", requirePermission("dms.edit"), async (req, res) => {
  const id = Number(req.params.id);
  const destinationId = Number(req.body?.destinationFolderId);
  if (!Number.isSafeInteger(id) || id <= 0 || !Number.isSafeInteger(destinationId) || destinationId <= 0) {
    return res.status(400).json({ message: "Valid folder IDs are required." });
  }
  const pool = await getDatabase();
  const transaction = new sql.Transaction(pool);
  let fromPath, toPath, moved = false;
  try {
    await transaction.begin();
    const folders = await new sql.Request(transaction).input("id",sql.Int,id)
      .input("destinationId",sql.Int,destinationId).query(`
        SELECT * FROM dbo.DMS_Folders WITH (UPDLOCK, HOLDLOCK)
        WHERE Id IN (@id,@destinationId) AND IsDeleted=0;
      `);
    const folder = folders.recordset.find(f => f.Id === id);
    const destination = folders.recordset.find(f => f.Id === destinationId);
    if (!folder || !destination) {
      await transaction.rollback(); return res.status(404).json({ message: "Folder or destination not found." });
    }
    if (folder.LogicalPath === "/") {
      await transaction.rollback(); return res.status(400).json({ message: "Root folder cannot be moved." });
    }
    if (folder.Id === destination.Id || destination.LogicalPath === folder.LogicalPath ||
      destination.LogicalPath.startsWith(folder.LogicalPath + "/")) {
      await transaction.rollback(); return res.status(400).json({ message: "Cannot move a folder into itself or one of its children." });
    }
    if (folder.ParentId === destination.Id) {
      await transaction.rollback(); return res.status(400).json({ message: "Folder is already in this location." });
    }
    const newLogical = destination.LogicalPath === "/" ? `/${folder.Name}` : `${destination.LogicalPath}/${folder.Name}`;
    const duplicate = await new sql.Request(transaction)
      .input("parentId",sql.Int,destination.Id).input("name",sql.NVarChar(255),folder.Name)
      .query(`SELECT TOP 1 Id FROM dbo.DMS_Folders WHERE ParentId=@parentId AND LOWER(Name)=LOWER(@name) AND IsDeleted=0;`);
    if (duplicate.recordset.length) {
      await transaction.rollback(); return res.status(409).json({ message: "A folder with this name already exists in the destination." });
    }
    const duplicateDocument = await new sql.Request(transaction)
      .input('folderId',sql.Int,destination.Id).input('name',sql.NVarChar(255),folder.Name)
      .query('SELECT TOP 1 Id FROM dbo.DMS_Documents WITH (UPDLOCK,HOLDLOCK) WHERE FolderId=@folderId AND LOWER(OriginalName)=LOWER(@name) AND IsDeleted=0;');
    if (duplicateDocument.recordset.length) {
      await transaction.rollback(); return res.status(409).json({message:'A document with this name exists at the destination.'});
    }
    fromPath = folder.PhysicalPath;
    toPath = path.join(destination.PhysicalPath, folder.Name);
    await fsPromises.access(destination.PhysicalPath);
    if (fs.existsSync(toPath)) {
      await transaction.rollback(); return res.status(409).json({ message: "A physical folder already exists in the destination." });
    }
    await fsPromises.rename(fromPath,toPath);
    moved = true;
    // Use prefix slicing, not REPLACE(), so similarly named paths cannot be corrupted.
    await new sql.Request(transaction)
      .input("id",sql.Int,id)
      .input("parentId",sql.Int,destination.Id)
      .input("oldLogical",sql.NVarChar(1000),folder.LogicalPath)
      .input("newLogical",sql.NVarChar(1000),newLogical)
      .input("oldPhysical",sql.NVarChar(1000),fromPath)
      .input("newPhysical",sql.NVarChar(1000),toPath)
      .input("by",sql.NVarChar(255),getChangedBy(req))
      .query(`
        UPDATE dbo.DMS_Folders SET
          ParentId=CASE WHEN Id=@id THEN @parentId ELSE ParentId END,
          LogicalPath=@newLogical + SUBSTRING(LogicalPath,LEN(@oldLogical)+1,1000),
          PhysicalPath=@newPhysical + SUBSTRING(PhysicalPath,LEN(@oldPhysical)+1,1000),
          UpdatedAt=SYSUTCDATETIME(),UpdatedBy=@by
        WHERE IsDeleted=0 AND (Id=@id OR LEFT(LogicalPath,LEN(@oldLogical)+1)=@oldLogical+'/');
        UPDATE dbo.DMS_Documents SET
          FolderPath=@newLogical + SUBSTRING(FolderPath,LEN(@oldLogical)+1,1000),
          StoredPath=@newPhysical + SUBSTRING(StoredPath,LEN(@oldPhysical)+1,1000),
          UpdatedAt=SYSUTCDATETIME(),UpdatedBy=@by
        WHERE IsDeleted=0 AND (FolderPath=@oldLogical OR LEFT(FolderPath,LEN(@oldLogical)+1)=@oldLogical+'/');
      `);
    await transaction.commit();
    try {
      await moveMetadataSubtree(folder.LogicalPath, newLogical);
      await syncSubtreeWithDB(pool, newLogical);
    } catch (metadataError) {
      console.error('CRITICAL: folder move sidecar sync failed, reconcile metadata', metadataError);
      return res.status(503).json({message:'Folder moved, metadata reconciliation required.'});
    }
    res.json({ message: "Folder moved.", folderId:id, parentId:destination.Id });
  } catch (error) {
    try { await transaction.rollback(); } catch { /* closed */ }
    if (moved) {
      try { await fsPromises.rename(toPath,fromPath); }
      catch (revertError) { console.error("CRITICAL: folder move rollback failed", { fromPath,toPath,revertError }); }
    }
    console.error("DMS folder move failed:",error);
    res.status(500).json({ message: "Could not move folder.", error:error.message });
  }
});

//.....................................EXPORTS..............................................//
// Return actionable JSON for multipart failures instead of Express's HTML error page.
router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    return res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({
      message: error.code === "LIMIT_FILE_SIZE"
        ? "File exceeds the 50 MB upload limit."
        : `Upload could not be processed (${error.code}).`
    });
  }
  return next(error);
});

export default router;
