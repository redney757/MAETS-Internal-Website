import fs from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";
import { sql, getDatabase } from "../../Core/Database/connection.js";
import { DMSQueries } from "./QueryVariables.js";
import { assertItemName, syncFolderWithDB } from "../../Core/DMS/metadata.js";

const INVALID_FOLDER_CHARS = /[\/\\:*?"<>|]/;

function validateFolderName(name) {
  if (typeof name !== "string" || !name.trim()) throw new Error("Folder name is required.");
  const cleanName = name.trim();
  if (cleanName === "." || cleanName === ".." || INVALID_FOLDER_CHARS.test(cleanName)) {
    throw new Error('Folder name cannot contain / \\ : * ? " < > |');
  }
  return cleanName;
}

// Folder order is always alphabetical; there is no manual sort position.
export async function getAllDMSFolders() {
  const pool = await getDatabase();
  const result = await pool.request().query(`
    SELECT * FROM dbo.DMS_Folders WHERE IsDeleted=0 ORDER BY Name ASC, Id ASC;
  `);
  return result.recordset || [];
}

export async function getDMSFolderById(id) {
  const pool = await getDatabase();
  const result = await pool.request().input("id", sql.Int, Number(id))
    .query(DMSQueries.getDMSFolderById);
  return result.recordset[0] || null;
}

export async function createDMSFolder({ name, parentId, createdBy }) {
  const pool = await getDatabase();
  const cleanName = assertItemName(validateFolderName(name));
  if (!parentId) throw new Error("Parent folder is required.");
  const parent = await getDMSFolderById(parentId);
  if (!parent) throw new Error("Parent folder not found.");
  const logicalPath = parent.LogicalPath === "/" ? `/${cleanName}` : `${parent.LogicalPath}/${cleanName}`;
  const physicalPath = path.join(parent.PhysicalPath, cleanName);
  const conflicts = await pool.request()
    .input('parentId', sql.Int, Number(parentId))
    .input('name', sql.NVarChar(255), cleanName)
    .query(`SELECT TOP 1 Id FROM dbo.DMS_Folders WHERE ParentId=@parentId AND LOWER(Name)=LOWER(@name) AND IsDeleted=0`);
  const files = await pool.request().input('parentId', sql.Int, Number(parentId))
    .input('name', sql.NVarChar(255), cleanName)
    .query(`SELECT TOP 1 Id FROM dbo.DMS_Documents WHERE FolderId=@parentId AND LOWER(OriginalName)=LOWER(@name) AND IsDeleted=0`);
  if (conflicts.recordset.length || files.recordset.length) throw new Error('An item with that name already exists.');
  try { await fs.mkdir(physicalPath); }
  catch (error) {
    if (error.code === 'EEXIST') throw new Error('Physical folder already exists at the destination.');
    throw error;
  }
  let result;
  try { result = await pool.request()
    .input("name", sql.NVarChar(255), cleanName)
    .input("parentId", sql.Int, Number(parentId))
    .input("logicalPath", sql.NVarChar(1000), logicalPath)
    .input("physicalPath", sql.NVarChar(1000), physicalPath)
    .input("createdBy", sql.NVarChar(255), createdBy || "SYSTEM")
    .query(DMSQueries.createDMSFolder);
    await syncFolderWithDB(pool, result.recordset[0]);
  } catch (error) {
    // The folder was newly created; don't leave an empty orphan if metadata or SQL fails.
    if (result?.recordset?.[0]?.Id) {
      await pool.request().input('id',sql.Int,result.recordset[0].Id)
        .query('DELETE FROM dbo.DMS_Folders WHERE Id=@id').catch(e=>console.error('CRITICAL: folder creation rollback failed',e));
    }
    await fs.rmdir(physicalPath).catch(() => {});
    throw error;
  }
  return result.recordset[0];
}

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain"
]);

export async function createDMSDocumentRecord({ file, folderId, createdBy }) {
  const pool = await getDatabase();
  if (!file) throw new Error("Document file is required.");
  if (!folderId) throw new Error("Folder is required.");
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) throw new Error(`File type not allowed: ${file.mimetype}`);
  const folderResult = await pool.request().input("folderId", sql.Int, Number(folderId))
    .query(DMSQueries.folderResult);
  const folder = folderResult.recordset[0];
  if (!folder) throw new Error("Folder not found.");
  assertItemName(file.originalname);
  const conflictFolders = await pool.request().input('id', sql.Int, Number(folder.Id))
    .input('name', sql.NVarChar(255), file.originalname)
    .query('SELECT TOP 1 Id FROM dbo.DMS_Folders WHERE ParentId=@id AND LOWER(Name)=LOWER(@name) AND IsDeleted=0');
  const conflictFiles = await pool.request().input('id', sql.Int, Number(folder.Id))
    .input('name', sql.NVarChar(255), file.originalname)
    .query('SELECT TOP 1 Id FROM dbo.DMS_Documents WHERE FolderId=@id AND LOWER(OriginalName)=LOWER(@name) AND IsDeleted=0');
  if (conflictFolders.recordset.length || conflictFiles.recordset.length) throw new Error('An item with that name already exists.');
  const extension = path.extname(file.originalname).toLowerCase();
  const storedName = `${randomUUID()}${extension}`;
  const storedPath = path.join(folder.PhysicalPath, storedName);
  const result = await pool.request()
    .input("folderId", sql.Int, Number(folder.Id))
    .input("originalName", sql.NVarChar(255), file.originalname)
    .input("storedName", sql.NVarChar(255), storedName)
    .input("storedPath", sql.NVarChar(1000), storedPath)
    .input("folderPath", sql.NVarChar(1000), folder.LogicalPath)
    .input("mimeType", sql.NVarChar(150), file.mimetype)
    .input("extension", sql.NVarChar(20), extension)
    .input("sizeBytes", sql.BigInt, file.size)
    .input("author", sql.NVarChar(255), createdBy || "SYSTEM")
    .input("createdBy", sql.NVarChar(255), createdBy || "SYSTEM")
    .query(DMSQueries.createDMSDocumentRecord);
  return { document: result.recordset[0], storedPath };
}

export async function getDMSDocumentsByFolder(folderId) {
  const pool = await getDatabase();
  const result = await pool.request().input('folderId', sql.Int, Number(folderId)).query(`
    SELECT * FROM dbo.DMS_Documents WHERE FolderId=@folderId AND IsDeleted=0
    ORDER BY OriginalName ASC, Id ASC;
  `);
  return result.recordset || [];
}
