import { sql, getDatabase } from "../../Core/Database/connection.js";
/**
 * @async @function insertAudit() inserts an audit record into the Application_Audit table in the database.
 * @param {Object} params - The parameters for the audit record
 * @param {string} params.auditType - The type of audit (default: "LANDING")
 * @param {string} params.tableName - The name of the table being audited (default: "Landing_Quick_Access_Links")
 * @param {string|number} params.recordId - The ID of the record being audited
 * @param {string} params.fieldName - The name of the field being audited
 * @param {string|null} params.oldValue - The old value of the field (default: null)
 * @param {string|null} params.newValue - The new value of the field (default: null)
 * @param {string} params.actionType - The type of action performed (e.g., "INSERT", "UPDATE", "DELETE")
 * @param {string} params.changedBy - The user who made the change (default: "SYSTEM")
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameters for the SQL query using the provided parameters
 * EXECUTE the SQL query to insert an audit record into the Application_Audit table with the provided parameters
 */
export async function insertAudit({
  auditType = "LANDING",
  tableName = "Landing_Quick_Access_Links",
  recordId,
  fieldName,
  oldValue = null,
  newValue = null,
  actionType,
  changedBy = "SYSTEM"
}) {
  const pool = await getDatabase();
  await pool.request()
    .input("auditType", sql.NVarChar(50), auditType)
    .input("tableName", sql.NVarChar(128), tableName)
    .input("recordId", sql.NVarChar(50), String(recordId))
    .input("fieldName", sql.NVarChar(128), fieldName)
    .input("oldValue", sql.NVarChar(sql.MAX), oldValue)
    .input("newValue", sql.NVarChar(sql.MAX), newValue)
    .input("actionType", sql.NVarChar(100), actionType)
    .input("changedBy", sql.NVarChar(100), changedBy)
    .query(`
      INSERT INTO dbo.Application_Audit
      (
        AUDIT_TYPE,
        TABLE_NAME,
        RECORD_ID,
        FIELD_NAME,
        OLD_VALUE,
        NEW_VALUE,
        ACTION_TYPE,
        CHANGED_BY
      )
      VALUES
      (
        @auditType,
        @tableName,
        @recordId,
        @fieldName,
        @oldValue,
        @newValue,
        @actionType,
        @changedBy
      )
    `);
}
/**
 * @async @function getQuickAccessLinks() retrieves all quick access links from the database.
 * @returns {Array} An array of quick access link objects
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to retrieve all quick access links
 * MAP the result set to an array of quick access link objects
 * RETURN the array of quick access link objects
 */
export async function getQuickAccessLinks() {
  const pool = await getDatabase();

  const result = await pool.request().query(`
    SELECT
      Id,
      TITLE,
      SUBTITLE,
      URL,
      IMAGE_URL,
      SORT_ORDER,
      CREATED_BY,
      UPLOADED_AT
    FROM dbo.Landing_Quick_Access_Links
    ORDER BY SORT_ORDER ASC, Id ASC
  `);

  return result.recordset.map(row => ({
    id: row.Id,
    title: row.TITLE,
    subtitle: row.SUBTITLE,
    url: row.URL,
    imageUrl: row.IMAGE_URL || `/api/landing/quick-access/${row.Id}/image`,
    sortOrder: row.SORT_ORDER,
    createdBy: row.CREATED_BY,
    uploadedAt: row.UPLOADED_AT
  }));
}
/**
 * @async @function createQuickAccessLink() creates a new quick access link in the database and logs the action in the audit table.
 * @param {Object} params - The parameters for the new quick access link
 * @param {string} params.title - The title of the quick access link
 * @param {string} params.subtitle - The subtitle of the quick access link
 * @param {string} params.url - The URL of the quick access link
 * @param {string} [params.imageUrl] - The URL of the image for the quick access link
 * @param {Object} [params.file] - The file object containing image data
 * @param {string} [params.createdBy="SYSTEM"] - The user who created the quick access link
 * @returns {Object} The created quick access link object
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameters for the SQL query using the provided parameters
 * EXECUTE the SQL query to insert a new quick access link
 * LOG the action in the audit table with old and new values
 * RETURN the created quick access link object
 */
export async function createQuickAccessLink({
  title,
  subtitle,
  url,
  imageUrl,
  file,
  createdBy = "SYSTEM"
}) {
  const pool = await getDatabase();

  const result = await pool.request()
    .input("title", sql.NVarChar(100), title)
    .input("subtitle", sql.NVarChar(150), subtitle)
    .input("url", sql.NVarChar(1000), url)
    .input("imageUrl", sql.NVarChar(sql.MAX), imageUrl || null)
    .input("imageData", sql.VarBinary(sql.MAX), file?.buffer || null)
    .input("imageMimeType", sql.NVarChar(100), file?.mimetype || null)
    .input("imageFileName", sql.NVarChar(255), file?.originalname || null)
    .input("createdBy", sql.NVarChar(50), createdBy)
    .query(`
      INSERT INTO dbo.Landing_Quick_Access_Links
      (
        TITLE,
        SUBTITLE,
        URL,
        IMAGE_URL,
        IMAGE_DATA,
        IMAGE_MIME_TYPE,
        IMAGE_FILE_NAME,
        CREATED_BY
      )
      OUTPUT INSERTED.*
      VALUES
      (
        @title,
        @subtitle,
        @url,
        @imageUrl,
        @imageData,
        @imageMimeType,
        @imageFileName,
        @createdBy
      )
    `);

  const created = result.recordset[0];

  await insertAudit({
    recordId: created.Id,
    fieldName: "QUICK_ACCESS_LINK",
    oldValue: null,
    newValue: `${created.TITLE} | ${created.URL}`,
    actionType: "INSERT",
    changedBy: createdBy
  });

  return created;
}
/**
 * @async @function getQuickAccessImage() retrieves the image data and MIME type for a specific quick access link from the database.
 * @param {number} id - The ID of the quick access link to retrieve
 * @returns {Object} An object containing the image data and MIME type
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to retrieve the image data and MIME type for the specified quick access link
 * RETURN the retrieved image data and MIME type
 */
export async function getQuickAccessImage(id) {
  const pool = await getDatabase();

  const result = await pool.request()
    .input("id", sql.Int, id)
    .query(`
      SELECT
        IMAGE_DATA,
        IMAGE_MIME_TYPE
      FROM dbo.Landing_Quick_Access_Links
      WHERE Id = @id
    `);

  return result.recordset[0] || null;
}
/**
 * @async @function deleteQuickAccessLink() deletes an existing quick access link from the database and logs the action in the audit table.
 * @param {number} id - The ID of the quick access link to delete
 * @param {string} [changedBy="SYSTEM"] - The user who made the change
 * @returns {number} The number of rows affected by the delete operation
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * QUERY the database to check if the quick access link exists
 * IF the quick access link does not exist, RETURN 0
 * EXECUTE the SQL query to delete the existing quick access link
 * LOG the action in the audit table with old and new values
 * RETURN the number of rows affected by the delete operation
 */
export async function deleteQuickAccessLink(id, changedBy = "SYSTEM") {
  const pool = await getDatabase();

  const existingResult = await pool.request()
    .input("id", sql.Int, id)
    .query(`
      SELECT TOP 1 *
      FROM dbo.Landing_Quick_Access_Links
      WHERE Id = @id
    `);

  const existing = existingResult.recordset[0];

  if (!existing) {
    return 0;
  }

  const result = await pool.request()
    .input("id", sql.Int, id)
    .query(`
      DELETE FROM dbo.Landing_Quick_Access_Links
      WHERE Id = @id
    `);

  if (result.rowsAffected[0] > 0) {
    await insertAudit({
      recordId: id,
      fieldName: "QUICK_ACCESS_LINK",
      oldValue: `${existing.TITLE} | ${existing.URL}`,
      newValue: null,
      actionType: "DELETE",
      changedBy
    });
  }

  return result.rowsAffected[0];
}
/**
 * @async @function updateQuickAccessLink() updates an existing quick access link in the database and logs the action in the audit table.
 * @param {Object} params - The parameters for updating the quick access link
 * @param {number} params.id - The ID of the quick access link to update
 * @param {string} [params.title] - The new title of the quick access link
 * @param {string} [params.subtitle] - The new subtitle of the quick access link
 * @param {string} [params.url] - The new URL of the quick access link
 * @param {string} [params.imageUrl] - The new URL of the image for the quick access link
 * @param {Object} [params.file] - The file object containing new image data
 * @param {string} [params.changedBy="SYSTEM"] - The user who made the change
 * @returns {Object} An object indicating whether the update was successful and the fields that were changed
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * QUERY the database to check if the quick access link exists
 * IF the quick access link does not exist, THROW an error
 * DETERMINE which fields have changed
 * IF no fields have changed, RETURN an object indicating no update
 * 
 * EXECUTE the SQL query to update the quick access link
 * LOG the changes in the audit table
 * RETURN an object indicating the update was successful and the changed fields
 */
export async function updateQuickAccessLink({
  id,
  title,
  subtitle,
  url,
  imageUrl,
  file,
  changedBy = "SYSTEM"
}) {
  const pool = await getDatabase();

  const existingResult = await pool.request()
    .input("id", sql.Int, id)
    .query(`
      SELECT TOP 1 *
      FROM dbo.Landing_Quick_Access_Links
      WHERE Id = @id
    `);

  const existing = existingResult.recordset[0];

  if (!existing) {
    throw new Error("Quick access link not found.");
  }

  const changes = [];
/**
 * @function addChange() adds a change record to the changes array if the old and new values are different.
 * @param {string} fieldName - The name of the field being changed
 * @param {string|null} oldValue - The old value of the field
 * @param {string|null} newValue - The new value of the field
 * Pseudocode:
 * IF oldValue is not equal to newValue, ADD a change record to the changes array with the field name, old value, and new value
 */
  function addChange(fieldName, oldValue, newValue) {
    const oldText = oldValue ?? "";
    const newText = newValue ?? "";

    if (oldText !== newText) {
      changes.push({
        fieldName,
        oldValue: oldText,
        newValue: newText
      });
    }
  }

  addChange("TITLE", existing.TITLE, title);
  addChange("SUBTITLE", existing.SUBTITLE, subtitle);
  addChange("URL", existing.URL, url);
  addChange("IMAGE_URL", existing.IMAGE_URL, imageUrl || null);

  if (file?.buffer) {
    changes.push({
      fieldName: "IMAGE_FILE",
      oldValue: existing.IMAGE_FILE_NAME || "[EXISTING IMAGE]",
      newValue: file.originalname || "[NEW IMAGE]"
    });
  }

  if (changes.length === 0) {
    return {
      updated: false,
      changedFields: []
    };
  }

  await pool.request()
    .input("id", sql.Int, id)
    .input("title", sql.NVarChar(100), title)
    .input("subtitle", sql.NVarChar(150), subtitle)
    .input("url", sql.NVarChar(1000), url)
    .input("imageUrl", sql.NVarChar(sql.MAX), imageUrl || null)
    .input("imageData", sql.VarBinary(sql.MAX), file?.buffer || null)
    .input("imageMimeType", sql.NVarChar(100), file?.mimetype || null)
    .input("imageFileName", sql.NVarChar(255), file?.originalname || null)
    .query(`
      UPDATE dbo.Landing_Quick_Access_Links
      SET
        TITLE = @title,
        SUBTITLE = @subtitle,
        URL = @url,
        IMAGE_URL = @imageUrl,
        IMAGE_DATA = COALESCE(@imageData, IMAGE_DATA),
        IMAGE_MIME_TYPE = COALESCE(@imageMimeType, IMAGE_MIME_TYPE),
        IMAGE_FILE_NAME = COALESCE(@imageFileName, IMAGE_FILE_NAME)
      WHERE Id = @id
    `);

  for (const change of changes) {
    await insertAudit({
      recordId: id,
      fieldName: change.fieldName,
      oldValue: change.oldValue,
      newValue: change.newValue,
      actionType: "UPDATE",
      changedBy
    });
  }

  return {
    updated: true,
    changedFields: changes.map(change => change.fieldName)
  };
}