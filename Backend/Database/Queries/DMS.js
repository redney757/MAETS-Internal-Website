// Import file system module for handling promises asynchronously.
import fs from "fs/promises";
// Import path module for handling and transforming file paths.
import path from "path";
// Import SQL Server client and utilities for database operations.
// See: Client.js - //MainProjectFolder/Backend/Database/Client.js in the README.md file
import { sql, pool, poolConnect } from "../Client.js";
//Import randomUUID from crypto for generating unique identifiers for documents.
import { randomUUID } from "crypto";
import { DMSQueries } from "./QueryVariables.js";
/**
 * Const to prevent invalid characters in folder names for DMS (Document Management System).
 * @constant {RegExp} INVALID_FOLDER_CHARS - Regular expression to match invalid characters in folder names.
 * Invalid characters include: / \ : * ? " < > |
 */
const INVALID_FOLDER_CHARS = /[\/\\:*?"<>|]/;

/**
 * Validate a folder name for DMS (Document Management System).
 * @function validateFolderName() validates a given folder name against invalid characters and reserved names.
 * @param {string} name - The folder name to validate.
 * @constant cleanName - The trimmed version of the folder name.
 * @returns {string} - The validated and cleaned folder name.
 * @throws {Error} - If the folder name is invalid.
 */
function validateFolderName(name) {
  if (!name || !name.trim()) {
    throw new Error("Folder name is required.");
  }

  const cleanName = name.trim();

  if (cleanName === "." || cleanName === "..") {
    throw new Error("Invalid folder name.");
  }

  if (INVALID_FOLDER_CHARS.test(cleanName)) {
    throw new Error('Folder name cannot contain / \\ : * ? " < > |');
  }

  return cleanName;
}
/**
 * Retrieve all DMS (Document Management System) folders from the database.
 * @async @function getAllDMSFolders() retrieves all folders from the DMS_Folders table in the database.
 * @constant {result} - The result of the database query containing folder records.
 * @constant {recordset} - The array of folder records retrieved from the database.
 * @returns {Promise<Array>} - A promise that resolves to an array of folder objects.
 * @throws {Error} - If there is an error during the database query.
 * 
 * @pseudo
 * FUNCTION getAllDMSFolders():
 *   WAIT FOR database connection pool to be ready
 *   EXECUTE SQL query to SELECT all non-deleted folders from DMS_Folders table
 *   ORDER results by LogicalPath in ascending order
 *   RETURN array of folder records OR empty array if no records found
 */
export async function getAllDMSFolders() {
  // Wait for the database connection pool to be ready
  await poolConnect;

  // Execute SQL query to retrieve all non-deleted folders ordered by logical path
        const result = await pool.request().query(DMSQueries.getAllDMSFolders);

  // Return the recordset array or empty array if no results
  return result.recordset || [];
}

/**
 * Retrieves a DMS folder by its ID
 * @async @function
 * @param {number} id - The folder ID
 * @returns {Promise<Object|null>} The folder object or null if not found
 * @throws {Error} If database connection fails
 * 
 * Pseudo code:
 * - Wait for database connection pool to be ready
 * - Create a database request with folder ID parameter
 * - Query DMS_Folders table for non-deleted folder matching ID
 * - Return the first result or null if no results
 */
export async function getDMSFolderById(id) {
  await poolConnect;

  const result = await pool.request()
    .input("id", sql.Int, Number(id))
    .query(DMSQueries.getDMSFolderById);

  return result.recordset[0] || null;
}
/**
 * Creates a new DMS folder
 * @async @function createDMSFolder() creates a new folder in the DMS_Folders table and the corresponding physical directory on the file system.
 * @param {Object} params - The folder creation parameters
 * @param {string} params.name - The folder name
 * @param {number} params.parentId - The parent folder ID
 * @param {string} params.createdBy - The user who created the folder
 * @returns {Promise<Object>} The created folder object
 * @throws {Error} If folder creation fails
 */
export async function createDMSFolder({ name, parentId, createdBy }) {
  await poolConnect;

  const cleanName = validateFolderName(name);

  if (!parentId) {
    throw new Error("Parent folder is required.");
  }

  const parent = await getDMSFolderById(parentId);

  if (!parent) {
    throw new Error("Parent folder not found.");
  }

  const logicalPath =
    parent.LogicalPath === "/"
      ? `/${cleanName}`
      : `${parent.LogicalPath}/${cleanName}`;

  const physicalPath = path.join(parent.PhysicalPath, cleanName);

  await fs.mkdir(physicalPath, { recursive: true });

  const result = await pool.request()
    .input("name", sql.NVarChar(255), cleanName)
    .input("parentId", sql.Int, Number(parentId))
    .input("logicalPath", sql.NVarChar(1000), logicalPath)
    .input("physicalPath", sql.NVarChar(1000), physicalPath)
    .input("createdBy", sql.NVarChar(255), createdBy || "SYSTEM")
    .query(DMSQueries.createDMSFolder);

  return result.recordset[0];
}


/**
 * Allowed MIME types for DMS documents
 * @constant {Set<string>} ALLOWED_MIME_TYPES - Set of allowed MIME types for document uploads
 */
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain"
]);
/**
 * Creates a new DMS document record
 * @async @function createDMSDocumentRecord() creates a new document record in the DMS_Documents table and saves the uploaded file to the specified folder.
 * @param {Object} params - The document creation parameters
 * @param {Object} params.file - The uploaded file object
 * @param {number} params.folderId - The ID of the folder to store the document
 * @param {string} params.createdBy - The user who created the document
 * @returns {Promise<Object>} The created document object
 * @throws {Error} If document creation fails
 * Pseudocode:
 *  WAIT for database connection pool to be ready
 *  VALIDATE that file and folderId are provided
 *  CHECK if file MIME type is allowed
 *  RETRIEVE folder details from database using folderId
 *  IF folder not found, THROW error
 *  GENERATE unique stored name for the file using randomUUID and original file extension
 *  CONSTRUCT stored path by joining folder physical path and stored name
 *  INSERT new document record into DMS_Documents table with provided details and generated paths
 *  RETURN the created document record and stored path  
 */
export async function createDMSDocumentRecord({
  file,
  folderId,
  createdBy
}) {
  await poolConnect;

  if (!file) {
    throw new Error("Document file is required.");
  }

  if (!folderId) {
    throw new Error("Folder is required.");
  }

  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    throw new Error(`File type not allowed: ${file.mimetype}`);
  }
  /**
   * 
   */
  const folderResult = await pool.request()
    .input("folderId", sql.Int, Number(folderId))
    .query(DMSQueries.folderResult);

  const folder = folderResult.recordset[0];

  if (!folder) {
    throw new Error("Folder not found.");
  }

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

  return {
    document: result.recordset[0],
    storedPath
  };
}
/**
 * Retrieves all documents in a specific DMS folder
 * @async @function getDMSDocumentsByFolder() retrieves all documents from the DMS_Documents table for a given folder ID.
 * @param {number} folderId - The ID of the folder to retrieve documents from.
 * @returns {Promise<Array>} An array of document objects in the specified folder.
 * @throws {Error} If there is an error during the database query.
 * 
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * CREATE a database request with folder ID parameter
 * QUERY DMS_Documents table for non-deleted documents matching folder ID
 * ORDER results by Original Name in ascending order
 * RETURN array od document records OR empty array if no records found
*/
export async function getDMSDocumentsByFolder(folderId) {
  await poolConnect;

  const result = await pool.request()
    .input("folderId", sql.Int, Number(folderId))
    .query(DMSQueries.getDMSDocumentsByFolder);

  return result.recordset || [];
}