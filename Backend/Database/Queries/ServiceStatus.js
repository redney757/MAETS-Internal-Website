//..................................IMPORTS..............................................//
import { pool, sql, poolConnect } from "../Client.js"; //SEE Backend/Database/Client.js in the README.md for details on this file
/**
 * @async @function createServiceStatusReport() creates a service status report.
 * @param {Object} params - The parameters for creating the service status report
 * @param {string} params.serverName - The name of the server
 * @param {string} params.category - The category of the service
 * @param {string} params.overallStatus - The overall status of the service
 * @param {string} params.message - The message associated with the service status
 * @param {Array} params.checks - The checks associated with the service status
 * @returns {Object} An object containing the created service status report
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * FOR each check in checks
 *   EXECUTE the SQL query to merge the check into the current service status
 * RETURN the created service status report
 */
export async function createServiceStatusReport({
  serverName,
  category,
  overallStatus,
  message,
  checks
}) {
  await poolConnect;

  
  for (const check of checks || []) {
    await pool.request()
      .input("serverName", sql.NVarChar(150), serverName)
      .input("category", sql.NVarChar(100), category)
      .input("checkName", sql.NVarChar(200), check.name)
      .input("checkType", sql.NVarChar(100), check.type)
      .input("status", sql.NVarChar(50), check.status)
      .input("message", sql.NVarChar(sql.MAX), check.message || null)
      .input("rawValue", sql.NVarChar(sql.MAX), check.rawValue || null)
      .query(`
        MERGE dbo.Service_Status_Current AS target
        USING (
          SELECT
            @serverName AS SERVER_NAME,
            @category AS CATEGORY,
            @checkName AS CHECK_NAME
        ) AS source
        ON
          target.SERVER_NAME = source.SERVER_NAME
          AND target.CATEGORY = source.CATEGORY
          AND target.CHECK_NAME = source.CHECK_NAME

        WHEN MATCHED THEN
          UPDATE SET
            CHECK_TYPE = @checkType,
            STATUS = @status,
            MESSAGE = @message,
            RAW_VALUE = @rawValue,
            REPORTED_AT = SYSDATETIME(),
            UPDATED_AT = SYSDATETIME()

        WHEN NOT MATCHED THEN
          INSERT
          (
            SERVER_NAME,
            CATEGORY,
            CHECK_NAME,
            CHECK_TYPE,
            STATUS,
            MESSAGE,
            RAW_VALUE,
            REPORTED_AT,
            UPDATED_AT
          )
          VALUES
          (
            @serverName,
            @category,
            @checkName,
            @checkType,
            @status,
            @message,
            @rawvalue,
            SYSDATETIME(),
            SYSDATETIME()
          );
      `);
  }

  return {
    serverName,
    category,
    overallStatus,
    message,
    checksSaved: checks?.length || 0
  };
}
/**
 * @async @function getLatestServiceStatus() retrieves the latest service status.
 * @returns {Array} An array of the latest service status records
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to retrieve the latest service status records
 * RETURN the latest service status records
 */
export async function getLatestServiceStatus() {
  await poolConnect;

  const result = await pool.request().query(`
    SELECT
      Id,
      SERVER_NAME,
      CATEGORY,
      CHECK_NAME,
      CHECK_TYPE,
      STATUS,
      MESSAGE,
      RAW_VALUE,
      REPORTED_AT,
      UPDATED_AT,
      CASE
        WHEN REPORTED_AT < DATEADD(MINUTE, -10, SYSDATETIME())
          THEN 1
        ELSE 0
      END AS IS_STALE
    FROM dbo.Service_Status_Current
    ORDER BY CATEGORY, SERVER_NAME, CHECK_NAME
  `);

  return result.recordset;
}