//.................................IMPORTS..............................................//
import { sql, getDatabase } from "../../Core/Database/connection.js"; //SEE Backend/Database/Client.js in the README.md for details on this file

/**
 * @async @function getAnnouncements() retrieves all active landing announcements from the database.
 * @param {Object} options - Options for retrieving announcements
 * @param {boolean} options.includeInactiveWindow - Whether to include announcements outside the active window
 * @returns {Array} An array of landing announcement objects
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to retrieve all active landing announcements, optionally including those outside the active window
 * MAP the result set to an array of landing announcement objects
 * RETURN the array of landing announcement objects
 */
export async function getAnnouncements({ includeInactiveWindow = false } = {}) {
  const pool = await getDatabase();

  const request = pool.request();

  const result = await request.query(`
    SELECT
      Id,
      Title,
      Body,
      StartsAt,
      EndsAt,
      SortOrder,
      IsPinned,
      CreatedAt,
      CreatedBy,
      UpdatedAt,
      UpdatedBy
    FROM dbo.Landing_Announcements
    WHERE IsActive = 1
      ${
        includeInactiveWindow
          ? ""
          : `
      AND (StartsAt IS NULL OR StartsAt <= SYSDATETIME())
      AND (EndsAt IS NULL OR EndsAt >= SYSDATETIME())
          `
      }
    ORDER BY
      IsPinned DESC,
      SortOrder ASC,
      CreatedAt DESC;
  `);

  return result.recordset || [];
}
/**
 * @async @function createAnnouncement() creates a new landing announcement in the database.
 * @param {Object} params - The parameters for creating the announcement
 * @param {string} params.title - The title of the announcement
 * @param {string} params.body - The body content of the announcement
 * @param {Date|string} [params.startsAt] - The start date and time of the announcement
 * @param {Date|string} [params.endsAt] - The end date and time of the announcement
 * @param {number} [params.sortOrder=0] - The sort order of the announcement
 * @param {boolean} [params.isPinned=false] - Whether the announcement is pinned
 * @param {string} [params.createdBy="SYSTEM"] - The user who created the announcement
 * @returns {Object} The created announcement object
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameters for the SQL query
 * EXECUTE the SQL query to insert a new announcement into the database
 * RETURN the created announcement object
 */
export async function createAnnouncement({
  title,
  body,
  startsAt,
  endsAt,
  sortOrder,
  isPinned,
  createdBy
}) {
  const pool = await getDatabase();

  const result = await pool.request()
    .input("title", sql.NVarChar(200), title)
    .input("body", sql.NVarChar(sql.MAX), body)
    .input("startsAt", sql.DateTime2, startsAt ? new Date(startsAt) : null)
.input("endsAt", sql.DateTime2, endsAt ? new Date(endsAt) : null)
    .input("sortOrder", sql.Int, Number(sortOrder || 0))
    .input("isPinned", sql.Bit, Boolean(isPinned))
    .input("createdBy", sql.NVarChar(255), createdBy || "SYSTEM")
    .query(`
      INSERT INTO dbo.Landing_Announcements
      (
        Title,
        Body,
        StartsAt,
        EndsAt,
        SortOrder,
        IsPinned,
        CreatedBy
      )
      OUTPUT INSERTED.*
      VALUES
      (
        @title,
        @body,
        @startsAt,
        @endsAt,
        @sortOrder,
        @isPinned,
        @createdBy
      );
    `);

  return result.recordset[0];
}
/**
 * @async @function updateAnnouncement() updates an existing landing announcement in the database.
 * @param {Object} params - The parameters for updating the announcement
 * @param {number} params.id - The ID of the announcement to update
 * @param {string} [params.title] - The new title of the announcement
 * @param {string} [params.body] - The new body content of the announcement
 * @param {Date|string} [params.startsAt] - The new start date and time of the announcement
 * @param {Date|string} [params.endsAt] - The new end date and time of the announcement
 * @param {number} [params.sortOrder] - The new sort order of the announcement
 * @param {boolean} [params.isPinned] - Whether the announcement is pinned
 * @param {string} [params.updatedBy="SYSTEM"] - The user who made the update
 * @returns {Object} The updated announcement object
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameters for the SQL query
 * EXECUTE the SQL query to update the announcement in the database
 * RETURN the updated announcement object
 */
export async function updateAnnouncement({
  id,
  title,
  body,
  startsAt,
  endsAt,
  sortOrder,
  isPinned,
  updatedBy
}) {
  const pool = await getDatabase();

  const result = await pool.request()
    .input("id", sql.Int, Number(id))
    .input("title", sql.NVarChar(200), title)
    .input("body", sql.NVarChar(sql.MAX), body)
    .input("startsAt", sql.DateTime2, startsAt ? new Date(startsAt) : null)
.input("endsAt", sql.DateTime2, endsAt ? new Date(endsAt) : null)
    .input("sortOrder", sql.Int, Number(sortOrder || 0))
    .input("isPinned", sql.Bit, Boolean(isPinned))
    .input("updatedBy", sql.NVarChar(255), updatedBy || "SYSTEM")
    .query(`
      UPDATE dbo.Landing_Announcements
      SET
        Title = @title,
        Body = @body,
        StartsAt = @startsAt,
        EndsAt = @endsAt,
        SortOrder = @sortOrder,
        IsPinned = @isPinned,
        UpdatedAt = SYSDATETIME(),
        UpdatedBy = @updatedBy
      OUTPUT INSERTED.*
      WHERE Id = @id
        AND IsActive = 1;
    `);

  return result.recordset[0] || null;
}

/**
 * @async @function deleteAnnouncement() deletes an existing landing announcement in the database.
 * @param {Object} params - The parameters for deleting the announcement
 * @param {number} params.id - The ID of the announcement to delete
 * @param {string} [params.updatedBy="SYSTEM"] - The user who made the deletion
 * @returns {Object} The deleted announcement object
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameters for the SQL query
 * EXECUTE the SQL query to delete the announcement in the database
 * RETURN the deleted announcement object
 */
export async function deleteAnnouncement({ id, updatedBy }) {
  const pool = await getDatabase();

  const result = await pool.request()
    .input("id", sql.Int, Number(id))
    .input("updatedBy", sql.NVarChar(255), updatedBy || "SYSTEM")
    .query(`
      UPDATE dbo.Landing_Announcements
      SET
        IsActive = 0,
        UpdatedAt = SYSDATETIME(),
        UpdatedBy = @updatedBy
      OUTPUT INSERTED.*
      WHERE Id = @id
        AND IsActive = 1;
    `);

  return result.recordset[0] || null;
}