//.....................................IMPORTS..............................................//
import express from "express"; //import the express module for creating the router and handling HTTP requests
import multer from "multer"; //import the multer module for handling file uploads
import fs from "fs"; //import the fs module for interacting with the file system
import fsPromises from "fs/promises"; //import the fs/promises module for using promise-based file system methods
import path from "path"; //import the path module for working with file and directory paths

import {
  getAllDMSFolders,
  createDMSFolder,
  createDMSDocumentRecord,
  getDMSDocumentsByFolder
} from "../Database/Queries/DMS.js"; //SEE Backend/Database/Queries/DMS.js in the README.md for details on this file

import { sql, pool } from "../Database/Client.js"; //SEE Backend/Database/Client.js in the README.md for details on this file
// create an instance of the express router to define routes for the Document Management System (DMS)
const router = express.Router();
//create a multer instance for handling file uploads, using memory storage and limiting file size to 50 MB
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024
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
  return req.session?.user?.username || req.body?.changedBy || "SYSTEM";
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
router.get("/folders", async (req, res) => {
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
router.post("/folders", async (req, res) => {
  try {
    const { name, parentId, createdBy } = req.body;

    const folder = await createDMSFolder({
      name,
      parentId,
      createdBy: createdBy || getChangedBy(req)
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
router.put("/folders/:id", async (req, res) => {
  try {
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

    await fsPromises.rename(oldPhysicalPath, newPhysicalPath);

    const updated = await pool.request()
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
          LogicalPath = REPLACE(LogicalPath, @oldLogicalPath, @newLogicalPath),
          PhysicalPath = REPLACE(PhysicalPath, @oldPhysicalPath, @newPhysicalPath),
          UpdatedAt = SYSUTCDATETIME(),
          UpdatedBy = @changedBy
        WHERE IsDeleted = 0
          AND (
            Id = @folderId
            OR LogicalPath LIKE @oldLogicalPath + '/%'
          );

        UPDATE dbo.DMS_Documents
        SET
          FolderPath = REPLACE(FolderPath, @oldLogicalPath, @newLogicalPath),
          StoredPath = REPLACE(StoredPath, @oldPhysicalPath, @newPhysicalPath),
          UpdatedAt = SYSUTCDATETIME(),
          UpdatedBy = @changedBy
        WHERE IsDeleted = 0
          AND (
            FolderPath = @oldLogicalPath
            OR FolderPath LIKE @oldLogicalPath + '/%'
          );

        SELECT TOP 1 *
        FROM dbo.DMS_Folders
        WHERE Id = @folderId;
      `);

    res.json(updated.recordset[0]);
  } catch (err) {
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
router.delete("/folders/:id", async (req, res) => {
  try {
    const folderId = Number(req.params.id);
    const deletedBy = getChangedBy(req);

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
      .query(`
        UPDATE dbo.DMS_Folders
        SET
          IsDeleted = 1,
          DeletedAt = SYSUTCDATETIME(),
          DeletedBy = @deletedBy,
          OriginalLogicalPath = LogicalPath,
          OriginalPhysicalPath = PhysicalPath,
          UpdatedAt = SYSUTCDATETIME(),
          UpdatedBy = @deletedBy
        WHERE IsDeleted = 0
          AND (
            Id = @id
            OR LogicalPath LIKE @logicalPath + '/%'
          );

        UPDATE dbo.DMS_Documents
        SET
          IsDeleted = 1,
          DeletedAt = SYSUTCDATETIME(),
          DeletedBy = @deletedBy,
          OriginalLogicalPath = FolderPath + '/' + OriginalName,
          OriginalPhysicalPath = StoredPath,
          UpdatedAt = SYSUTCDATETIME(),
          UpdatedBy = @deletedBy
        WHERE IsDeleted = 0
          AND (
            FolderPath = @logicalPath
            OR FolderPath LIKE @logicalPath + '/%'
          );
      `);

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
router.post("/documents/upload", upload.single("file"), async (req, res) => {
  try {
    const { folderId } = req.body;

    const createdBy = getChangedBy(req);

    const { document, storedPath } = await createDMSDocumentRecord({
      file: req.file,
      folderId,
      createdBy
    });

    await fsPromises.writeFile(storedPath, req.file.buffer);

    res.status(201).json(document);
  } catch (err) {
    console.error("DMS document upload failed:", err);
    res.status(400).json({
      message: "Failed to upload document.",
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
router.get("/folders/:folderId/documents", async (req, res) => {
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
router.get("/documents/search", async (req, res) => {
  try {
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
          Status,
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
        ORDER BY CreatedAt DESC;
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
router.get("/documents/:id/preview", async (req, res) => {
  try {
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
router.get("/documents/:id/download", async (req, res) => {
  try {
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
 * EXTRACT the updated metadata (originalName, author, status) from the request body
 * GET the username of the user making the changes
 * VALIDATE that the originalName is provided and not empty
 * UPDATE the document record in the database with the new metadata and updatedBy information
 * IF the document does not exist, RETURN a 404 error
 * RETURN the updated document object
 */
router.put("/documents/:id", async (req, res) => {
  try {
    const { originalName, author, status } = req.body;
    const changedBy = getChangedBy(req);

    if (!originalName?.trim()) {
      return res.status(400).json({ message: "Document name is required." });
    }

    const result = await pool.request()
      .input("id", sql.Int, Number(req.params.id))
      .input("name", sql.NVarChar(255), originalName.trim())
      .input("author", sql.NVarChar(255), author?.trim() || null)
      .input("status", sql.NVarChar(50), status?.trim() || "Available")
      .input("changedBy", sql.NVarChar(255), changedBy)
      .query(`
        UPDATE dbo.DMS_Documents
        SET
          OriginalName = @name,
          Author = @author,
          Status = @status,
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
router.delete("/documents/:id", async (req, res) => {
  try {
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
router.post("/documents/:id/replace", upload.single("file"), async (req, res) => {
  try {
    const changedBy = getChangedBy(req);

    if (!req.file) {
      return res.status(400).json({ message: "File required." });
    }

    const existing = await pool.request()
      .input("id", sql.Int, Number(req.params.id))
      .query(`
        SELECT TOP 1 *
        FROM dbo.DMS_Documents
        WHERE Id = @id
          AND IsDeleted = 0;
      `);

    const doc = existing.recordset[0];

    if (!doc) {
      return res.status(404).json({ message: "Document not found." });
    }

    await fsPromises.writeFile(doc.StoredPath, req.file.buffer);

    const updated = await pool.request()
      .input("id", sql.Int, Number(req.params.id))
      .input("size", sql.BigInt, req.file.size)
      .input("mimeType", sql.NVarChar(150), req.file.mimetype)
      .input("changedBy", sql.NVarChar(255), changedBy)
      .query(`
        UPDATE dbo.DMS_Documents
        SET
          SizeBytes = @size,
          MimeType = @mimeType,
          UpdatedAt = SYSUTCDATETIME(),
          UpdatedBy = @changedBy,
          VersionNumber = ISNULL(VersionNumber, 1) + 1
        OUTPUT INSERTED.*
        WHERE Id = @id;
      `);

    res.json(updated.recordset[0]);
  } catch (err) {
    console.error("Document replace failed:", err);
    res.status(500).json({
      message: "Document replace failed.",
      error: err.message
    });
  }
});
//.....................................EXPORTS..............................................//
export default router;