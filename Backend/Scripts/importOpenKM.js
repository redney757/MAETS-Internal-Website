// This script imports documents and folders from an OpenKM export into the MAETS DMS system.
import fs from "fs/promises"; // Use the promise-based fs module for async operations
import fsSync from "fs"; // Use the synchronous fs module for checking folder existence
import path from "path"; // Use the path module for handling file and directory paths
import { randomUUID } from "crypto"; // Use the crypto module to generate unique identifiers for documents and folders
import { getDatabase, sql } from "../Core/Database/connection.js";
import { archiveOpenKM, syncFolderWithDB, syncDocumentWithDB } from "../Core/DMS/metadata.js";


// Set the path to the .env file for loading environment variables


// Declare variables for SQL connection and pool
let pool;
// Define constants for the export and storage root directories
//This is the directory where the OpenKM export should be placed. The script will read from this directory and import the documents and folders into the MAETS DMS system.
const EXPORT_ROOT = "/home/admin/MAETS-DMS/imports/openkm-export";
//This is the directory where the imported documents will be stored in the MAETS DMS system. The script will create this directory if it does not exist.
const STORAGE_ROOT = "/home/admin/MAETS-DMS/storage/documents";
// This constant defines where the documents that are placed into the storage root are imported from. This is used to track the source of the documents in the database.
const IMPORTED_BY = "OPENKM_IMPORT";
// This object maps file extensions to their corresponding MIME types. It is used to determine the MIME type of a document based on its file extension when importing it into the MAETS DMS system.
const MIME_TYPES = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".txt": "text/plain",
  ".csv": "text/csv",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg"
};
//Create a function to decode OpenKM text values. This function replaces HTML entities with their corresponding characters, allowing for proper display of text in the MAETS DMS system.
// NOTE: Initially when attempting to import documents from OpenKM, Certain characters were not displaying correctly in the GUI. This was due to the fact that OpenKM encodes certain characters as HTML entities. The decodeOpenKMText function was created to decode these entities and ensure that the text displays correctly in the MAETS DMS system.
function decodeOpenKMText(value) {
  if (!value) return value;

  return String(value)
    .replaceAll("&#39;", "'")
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
}
// Create a function to convert OpenKM date objects to JavaScript Date objects. This function takes an OpenKM date object and returns a JavaScript Date object, which can be used for storing the date in the MAETS DMS system.
//NOTE: OpenKM stores dates in a custom format that includes year, month, day, hour, minute, and second. The okmDateToSqlDate function converts this format to a JavaScript Date object, which can be used for storing the date in the MAETS DMS system.
function okmDateToSqlDate(okmDate) {
  if (!okmDate) {
    return new Date();
  }

  return new Date(
    okmDate.year,
    okmDate.month - 1,
    okmDate.dayOfMonth,
    okmDate.hourOfDay || 0,
    okmDate.minute || 0,
    okmDate.second || 0
  );
}
// Create a function to check if a file is an OpenKM metadata file. This function takes a file path and returns true if the file has a .okm extension, indicating that it is an OpenKM metadata file, and false otherwise.
//NOTE: When exporting documents from OpenKM, each document is accompanied by a metadata file with the same name and a .okm extension. The isOkmFile function checks if a given file path corresponds to an OpenKM metadata file, allowing the script to skip these files during the import process.
function isOkmFile(filePath) {
  return filePath.toLowerCase().endsWith(".okm");
}
// Create a function to get the MIME type of a file based on its extension. This function takes a file path and returns the corresponding MIME type from the MIME_TYPES object, or "application/octet-stream" if the extension is not recognized.
//NOTE: The MIME type is used to determine how the file should be handled by the MAETS DMS system, such as displaying it in the browser or prompting for download.
function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] || "application/octet-stream";
}
// Create a function to get the logical path of a folder or document based on its relative path from the export root. This function takes a relative path and returns the corresponding logical path in the MAETS DMS system, which is used for organizing folders and documents in a hierarchical structure.
//NOTE: The logical path is used to uniquely identify folders and documents within the MAETS DMS system, allowing for consistent organization and retrieval.
function getLogicalPathFromRelative(relativePath) {
  const parts = relativePath
    .split(path.sep)
    .filter(Boolean)
    .map(decodeOpenKMText);

  return "/" + parts.join("/");
}
// Create a function to read the OpenKM metadata file for a given folder or document path. This function takes a folder or document path, reads the corresponding .okm file, and returns the parsed JSON object containing the metadata, or null if the file does not exist or cannot be read.
//NOTE: The OpenKM metadata file contains important information about the folder or document, such as its UUID, author, and creation date. The readOkmForPath function allows the script to access this metadata when importing folders and documents into the MAETS DMS system. An issue was encountered where certain documents were not importing correctly due to missing metadata. The readOkmForPath function was created to ensure that the script can access the necessary metadata for each folder and document during the import process.
async function readOkmForPath(itemPath) {
  const okmPath = `${itemPath}.okm`;

  try {
    const raw = await fs.readFile(okmPath, "utf8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
// Create a function to ensure that the root folder exists in the MAETS DMS system. This function checks if a folder with the logical path "/" exists in the database, and if not, it creates the root folder and its corresponding physical directory in the storage root.
//NOTE: The root folder is a special folder that serves as the top-level container for all other folders and documents in the MAETS DMS system. The ensureRootFolder function ensures that this folder exists before importing any other folders or documents, preventing errors and maintaining the integrity of the folder hierarchy.
/**
 * Ensures that the root folder exists in the database and storage.
 * @async @function ensureRootFolder
 * @returns {Promise<Object>} The root folder record from the database.
 * @throws {Error} If there is an error creating the root folder in the database or storage.
 * Pseudo-code:
 * 1. Connect to the database.
 * 2. Check if a folder with logical path '/' exists and is not deleted.
 * 3. If it exists, return the existing folder record.
 * 4. If it does not exist:
 *    a. Create the physical storage directory for the root folder.
 *    b. Insert a new folder record into the database with logical path '/' and physical path pointing to the storage root.
 *    c. Return the newly inserted folder record.
 */
async function ensureRootFolder() {


  const existing = await pool.request().query(`
    SELECT TOP 1 *
    FROM dbo.DMS_Folders
    WHERE LogicalPath = '/'
      AND IsDeleted = 0;
  `);

  if (existing.recordset[0]) {
    await syncFolderWithDB(pool, existing.recordset[0]);
    return existing.recordset[0];
  }

  await fs.mkdir(STORAGE_ROOT, { recursive: true });

  const inserted = await pool.request()
    .input("name", sql.NVarChar(255), "Root")
    .input("logicalPath", sql.NVarChar(1000), "/")
    .input("physicalPath", sql.NVarChar(1000), STORAGE_ROOT)
    .input("createdBy", sql.NVarChar(255), IMPORTED_BY)
    .query(`
      INSERT INTO dbo.DMS_Folders (
        Name,
        ParentId,
        LogicalPath,
        PhysicalPath,
        CreatedBy
      )
      OUTPUT INSERTED.*
      VALUES (
        @name,
        NULL,
        @logicalPath,
        @physicalPath,
        @createdBy
      );
    `);

  await syncFolderWithDB(pool, inserted.recordset[0]);
  return inserted.recordset[0];
}
// Create a function to get a folder record from the database by its logical path. This function takes a logical path as input and queries the database for a folder with that logical path that is not marked as deleted. If found, it returns the folder record; otherwise, it returns null.
/**
 * Gets a folder record from the database by its logical path.
 * @async @function getFolderByLogicalPath
 * @param {string} logicalPath - The logical path of the folder.
 * @returns {Promise<Object|null>} The folder record if found, otherwise null.
 * Pseudo-code:
 * 1. Connect to the database.
 * 2. Query the DMS_Folders table for a folder with the given logical path that is not deleted.
 * 3. If a record is found, return it; otherwise, return null.
 */
async function getFolderByLogicalPath(logicalPath) {
  const result = await pool.request()
    .input("logicalPath", sql.NVarChar(1000), logicalPath)
    .query(`
      SELECT TOP 1 *
      FROM dbo.DMS_Folders
      WHERE LogicalPath = @logicalPath
        AND IsDeleted = 0;
    `);

  return result.recordset[0] || null;
}
// Create a function to create a new folder record in the database. This function takes various parameters related to the folder, such as its UUID, name, parent ID, logical path, physical path, creation date, and creator. It inserts a new record into the DMS_Folders table and returns the newly inserted folder record.
/**
 * Creates a new folder record in the database.
 * @async @function createFolderRecord
 * @param {Object} params - The parameters for the new folder.
 * @param {string} params.folderUuid - The UUID of the folder.
 * @param {string} params.name - The name of the folder.
 * @param {number} params.parentId - The ID of the parent folder.
 * @param {string} params.logicalPath - The logical path of the folder.
 * @param {string} params.physicalPath - The physical path of the folder in storage.
 * @param {Date} params.createdAt - The creation date of the folder.
 * @param {string} params.createdBy - The creator of the folder.
 * @returns {Promise<Object>} The newly inserted folder record from the database.
 * Pseudo-code:
 * 1. Connect to the database.
 * 2. Insert a new record into the DMS_Folders table with the provided parameters.
 * 3. Return the newly inserted folder record.
 */
async function createFolderRecord({
  folderUuid,
  name,
  parentId,
  logicalPath,
  physicalPath,
  createdAt,
  createdBy
}) {
  const result = await pool.request()
    .input("folderUuid", sql.UniqueIdentifier, folderUuid)
    .input("name", sql.NVarChar(255), name)
    .input("parentId", sql.Int, parentId)
    .input("logicalPath", sql.NVarChar(1000), logicalPath)
    .input("physicalPath", sql.NVarChar(1000), physicalPath)
    .input("createdAt", sql.DateTime2, createdAt)
    .input("updatedAt", sql.DateTime2, createdAt)
    .input("createdBy", sql.NVarChar(255), createdBy)
    .query(`
      INSERT INTO dbo.DMS_Folders (
        FolderUuid,
        Name,
        ParentId,
        LogicalPath,
        PhysicalPath,
        CreatedAt,
        UpdatedAt,
        CreatedBy
      )
      OUTPUT INSERTED.*
      VALUES (
        @folderUuid,
        @name,
        @parentId,
        @logicalPath,
        @physicalPath,
        @createdAt,
        @updatedAt,
        @createdBy
      );
    `);

  const created = result.recordset[0];
  await syncFolderWithDB(pool, created);
  return created;
}
// Create a function to ensure that a folder exists for a given directory path. This function checks if a folder with the corresponding logical path exists in the database. If it does, it ensures that the physical directory exists in storage. If it does not exist, it recursively ensures that the parent folder exists, creates the physical directory, and inserts a new folder record into the database.
/**
 * Ensures that a folder exists for a given directory path.
 * @async @function ensureFolderForDirectory
 * @param {string} directoryPath - The directory path to ensure a folder for.
 * @returns {Promise<Object>} The folder record from the database.
 * Pseudo-code:
 * 1. Connect to the database.
 * 2. Get the relative path of the directory from the export root.
 * 3. If the relative path is empty or ".", ensure the root folder exists and return it.
 * 4. Get the logical path from the relative path.
 * 5. Check if a folder with the logical path exists in the database.
 * 6. If it exists, ensure the physical directory exists and return the existing folder record.
 * 7. If it does not exist, recursively ensure the parent folder exists.
 * 8. Create the physical directory for the current folder.
 * 9. Read the OpenKM metadata for the current directory.
 * 10. Generate a UUID for the folder (from metadata or new).
 * 11. Insert a new folder record into the database with the provided parameters.
 * 12. Return the newly inserted folder record.
 */
async function ensureFolderForDirectory(directoryPath) {


  const relativePath = path.relative(EXPORT_ROOT, directoryPath);

  if (!relativePath || relativePath === ".") {
    return await ensureRootFolder();
  }

  const logicalPath = getLogicalPathFromRelative(relativePath);
  const existing = await getFolderByLogicalPath(logicalPath);

  if (existing) {
    await archiveOpenKM(existing.FolderUuid, `${directoryPath}.okm`);
    await syncFolderWithDB(pool, existing);
    await fs.mkdir(existing.PhysicalPath, { recursive: true });
    return existing;
  }

  const parentDirectory = path.dirname(directoryPath);
  const parentFolder = await ensureFolderForDirectory(parentDirectory);

  const folderName = decodeOpenKMText(path.basename(directoryPath));
  const physicalPath = path.join(STORAGE_ROOT, ...relativePath.split(path.sep).map(decodeOpenKMText));

  const okm = await readOkmForPath(directoryPath);

  const folderUuid = okm?.uuid || randomUUID();
  const createdBy = decodeOpenKMText(okm?.author) || IMPORTED_BY;
  const createdAt = okmDateToSqlDate(okm?.created);

  await fs.mkdir(physicalPath, { recursive: true });

  const created = await createFolderRecord({
    folderUuid,
    name: folderName,
    parentId: parentFolder.Id,
    logicalPath,
    physicalPath,
    createdAt,
    createdBy
  });
  await archiveOpenKM(created.FolderUuid, `${directoryPath}.okm`);
  await syncFolderWithDB(pool, created);
  return created;
}
// Create a function to check if a document with a given UUID has already been imported into the database. This function queries the DMS_Documents table for a document with the specified UUID and returns true if it exists, or false otherwise.
/**
 * Checks if a document with the given UUID has already been imported.
 * @async @function documentAlreadyImported
 * @param {string} documentUuid - The UUID of the document to check.
 * @returns {Promise<boolean>} True if the document exists, false otherwise.
 * Pseudo-code:
 * 1. Connect to the database.
 * 2. Query the DMS_Documents table for a document with the given UUID.
 * 3. If a record is found, return true; otherwise, return false.
 */ 
async function documentAlreadyImported(documentUuid) {
  const result = await pool.request()
    .input("documentUuid", sql.UniqueIdentifier, documentUuid)
    .query(`
      SELECT TOP 1 Id
      FROM dbo.DMS_Documents
      WHERE DocumentUuid = @documentUuid;
    `);

  return !!result.recordset[0];
}
// Create a function to insert a new document record into the database. This function takes various parameters related to the document, such as its UUID, folder ID, original name, stored name, stored path, folder path, MIME type, extension, size in bytes, author, and creation date. It inserts a new record into the DMS_Documents table and returns the newly inserted document record.
/**
 * Inserts a new document record into the database.
 * @async @function insertDocumentRecord
 * @param {Object} params - The parameters for the new document.
 * @param {string} params.documentUuid - The UUID of the document.
 * @param {number} params.folderId - The ID of the folder containing the document.
 * @param {string} params.originalName - The original name of the document.
 * @param {string} params.storedName - The stored name of the document in storage.
 * @param {string} params.storedPath - The physical path of the document in storage.
 * @param {string} params.folderPath - The logical path of the folder containing the document.
 * @param {string} params.mimeType - The MIME type of the document.
 * @param {string} params.extension - The file extension of the document.
 * @param {number} params.sizeBytes - The size of the document in bytes.
 * @param {string} params.author - The author of the document.
 * @param {Date} params.createdAt - The creation date of the document.
 * @returns {Promise<Object>} The newly inserted document record from the database.
 * Pseudo-code:
 * 1. Connect to the database.
 * 2. Insert a new record into the DMS_Documents table with the provided parameters.
 * 3. Return the newly inserted document record.
 */
async function insertDocumentRecord({
  documentUuid,
  folderId,
  originalName,
  storedName,
  storedPath,
  folderPath,
  mimeType,
  extension,
  sizeBytes,
  author,
  createdAt
}) {
  const result = await pool.request()
    .input("documentUuid", sql.UniqueIdentifier, documentUuid)
    .input("folderId", sql.Int, folderId)
    .input("originalName", sql.NVarChar(255), originalName)
    .input("storedName", sql.NVarChar(255), storedName)
    .input("storedPath", sql.NVarChar(1000), storedPath)
    .input("folderPath", sql.NVarChar(1000), folderPath)
    .input("mimeType", sql.NVarChar(150), mimeType)
    .input("extension", sql.NVarChar(20), extension)
    .input("sizeBytes", sql.BigInt, sizeBytes)
    .input("author", sql.NVarChar(255), author)
    .input("createdAt", sql.DateTime2, createdAt)
    .input("updatedAt", sql.DateTime2, createdAt)
    .input("createdBy", sql.NVarChar(255), author || IMPORTED_BY)
    .query(`
      INSERT INTO dbo.DMS_Documents (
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
        CreatedAt,
        UpdatedAt,
        CreatedBy
      )
      OUTPUT INSERTED.*
      VALUES (
        @documentUuid,
        @folderId,
        @originalName,
        @storedName,
        @storedPath,
        @folderPath,
        @mimeType,
        @extension,
        @sizeBytes,
        @author,
        @createdAt,
        @updatedAt,
        @createdBy
      );
    `);

  return result.recordset[0];
}
// Create a function to import a document from a given file path. This function checks if the file is an OpenKM metadata file, ensures that the corresponding folder exists, reads the OpenKM metadata, checks if the document has already been imported, copies the file to storage, and inserts a new document record into the database.
/**
 * Imports a document from the given file path.
 * @param {string} filePath - The path to the document file.
 * @async @function importDocument
 * @returns {Promise<void>}
 * Pseudo-code:
 * 1. Check if the file is an OpenKM metadata file; if so, skip it.
 * 2. Get the file extension; if none, skip the file.
 * 3. Ensure the folder for the document's directory exists.
 * 4. Read the OpenKM metadata for the document.
 * 5. Generate a UUID for the document (from metadata or new).
 * 6. Check if the document has already been imported; if so, skip it.
 * 7. Decode the original name of the document.
 * 8. Construct the stored name and path for the document in storage.
 * 9. Get the file size and MIME type.
 * 10. Copy the document file to the storage path.
 * 11. Insert a new document record into the database with the provided parameters.
 * 12. Log the successful import of the document.
 */
async function importDocument(filePath) {
  if (isOkmFile(filePath)) return;

  const extension = path.extname(filePath).toLowerCase();

  if (!extension) {
    console.log(`Skipping file without extension: ${filePath}`);
    return;
  }

  const parentDirectory = path.dirname(filePath);
  const folder = await ensureFolderForDirectory(parentDirectory);

  const okm = await readOkmForPath(filePath);

  const documentUuid = okm?.uuid || randomUUID();

  if (await documentAlreadyImported(documentUuid)) {
    const existing = (await pool.request().input('uuid', sql.UniqueIdentifier, documentUuid)
      .query('SELECT TOP 1 * FROM dbo.DMS_Documents WHERE DocumentUuid=@uuid')).recordset[0];
    await archiveOpenKM(documentUuid, `${filePath}.okm`);
    if (existing) await syncDocumentWithDB(pool, existing);
    console.log(`Skipping already imported document: ${filePath}`);
    return;
  }

  const originalName = decodeOpenKMText(path.basename(filePath));
  const storedName = `${documentUuid}${extension}`;
  const storedPath = path.join(folder.PhysicalPath, storedName);

  const stat = await fs.stat(filePath);

  const author = decodeOpenKMText(okm?.author) || IMPORTED_BY;
  const createdAt = okmDateToSqlDate(okm?.created);
  const mimeType = getMimeType(filePath);

  await fs.copyFile(filePath, storedPath);

  const inserted = await insertDocumentRecord({
    documentUuid,
    folderId: folder.Id,
    originalName,
    storedName,
    storedPath,
    folderPath: folder.LogicalPath,
    mimeType,
    extension,
    sizeBytes: stat.size,
    author,
    createdAt
  });

  await archiveOpenKM(inserted.DocumentUuid, `${filePath}.okm`);
  await syncDocumentWithDB(pool, inserted);
  console.log(`Imported document ${inserted.Id}: ${folder.LogicalPath}/${originalName}`);
}
// Create a function to recursively walk through a directory and import all documents and folders. This function reads the contents of the directory, ensures that the corresponding folder exists, and processes each entry. If the entry is a directory, it recursively walks through it; if it is a file, it imports the document.
/**
 * Recursively walks through a directory and imports all documents and folders.
 * @async @function walkDirectory
 * @param {string} directoryPath - The path to the directory to walk.
 * @returns {Promise<void>}
 * Pseudo-code:
 * 1. Read the contents of the directory.
 * 2. Ensure the folder for the directory exists.
 * 3. For each entry in the directory:
 *    a. If the entry is a directory, recursively walk through it.
 *    b. If the entry is a file and not an OpenKM metadata file, import the document.
 */
async function walkDirectory(directoryPath) {
  const entries = await fs.readdir(directoryPath, { withFileTypes: true });

  await ensureFolderForDirectory(directoryPath);

  for (const entry of entries) {
    const fullPath = path.join(directoryPath, entry.name);

    if (entry.isDirectory()) {
      await walkDirectory(fullPath);
      continue;
    }

    if (entry.isFile() && !isOkmFile(fullPath)) {
      await importDocument(fullPath);
    }
  }
}
// Main function to initiate the OpenKM import process. This function connects to the database, ensures that the root folder exists, and starts walking through the export directory to import all documents and folders. It logs the progress and handles any errors that occur during the import process.
/**
 * Main function to initiate the OpenKM import process.
 * @async @function main
 * @returns {Promise<void>}
 * Pseudo-code:
 * 1. Import the database client and establish a connection.
 * 2. Log the start of the import process and the export and storage root directories.
 * 3. Check if the export root directory exists; if not, throw an error.
 * 4. Create the storage root directory if it does not exist.
 * 5. Ensure the root folder exists in the database and storage.
 * 6. Walk through the export directory to import all documents and folders.
 * 7. Log the completion of the import process and exit.
 * 8. Catch any errors that occur during the import process, log them, and exit with an error code.
 */
async function main() {

  pool = await getDatabase();
  console.log("Starting OpenKM import...");
  console.log("Export root:", EXPORT_ROOT);
  console.log("Storage root:", STORAGE_ROOT);

  if (!fsSync.existsSync(EXPORT_ROOT)) {
    throw new Error(`Export folder does not exist: ${EXPORT_ROOT}`);
  }

  await fs.mkdir(STORAGE_ROOT, { recursive: true });



  await ensureRootFolder();
  await walkDirectory(EXPORT_ROOT);

  console.log("OpenKM import completed.");
  process.exit(0);
}

main().catch(err => {
  console.error("OpenKM import failed:", err);
  process.exit(1);
});