//.................................IMPORTS..............................................//
import { pool, sql, poolConnect } from "../Client.js"; //SEE Backend/Database/Client.js in the README.md for details on this file

/**
 * @function cleanString() cleans a string value by converting it to a string and handling null or undefined values.
 * @param {any} value - The value to clean
 * @returns {string} - The cleaned string value
 * Pseudocode:
 *  IF value is an array, RETURN the first element as a string or an empty string if the array is empty
 *  IF value is null or undefined, RETURN an empty string
 *  OTHERWISE, RETURN the value converted to a string
 */
function cleanString(value) {
  if (Array.isArray(value)) {
    return value[0] ? String(value[0]) : "";
  }

  if (value === null || value === undefined) {
    return "";
  }

  return String(value);
}
/**
 * @async @function getUsersFromLDAP() retrieves all enabled users from the LDAP database.
 * @returns {Array} An array of user objects from the LDAP database
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to retrieve all enabled users from the LDAP database
 * RETURN the array of user objects
 */
async function getUsersFromLDAP() {
  await poolConnect;

  const result = await pool.request().query(`
      SELECT *
      FROM dbo.Users_From_LDAP
      WHERE IS_ENABLED = 1
      ORDER BY DISPLAY_NAME
    `)
    return result.recordset || [];
};

/**
 * @async @function getLDAPConfig() retrieves the LDAP configuration from the database.
 * @returns {Object} The LDAP configuration object
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * EXECUTE the SQL query to retrieve the LDAP configuration from the database
 * RETURN the LDAP configuration object
 */
async function getLDAPConfig() {
  await poolConnect;

  const result = await pool.request().query(`
    SELECT TOP 1 *
    FROM dbo.Active_Directory_Settings
  `);

  return result.recordset[0];
}

/**
 * @async @function writeAudit() writes an audit record to the database.
 * @param {Object} params - The parameters for the audit record
 * @param {string} [params.auditType="AUTH"] - The type of audit
 * @param {string} params.tableName - The name of the table
 * @param {string|number} params.recordId - The ID of the record
 * @param {string} [params.associatedValue=null] - The associated value
 * @param {string} params.fieldName - The name of the field
 * @param {string} [params.oldValue=null] - The old value
 * @param {string} [params.newValue=null] - The new value
 * @param {string} params.actionType - The type of action
 * @param {string} [params.changedBy="SYSTEM"] - The user who made the change
 * @returns {Promise<void>}
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameters for the SQL query
 * EXECUTE the SQL query to insert the audit record into the database
 */
async function writeAudit({
  auditType = "AUTH",
  tableName,
  recordId,
  associatedValue = null,
  fieldName,
  oldValue = null,
  newValue = null,
  actionType,
  changedBy = "SYSTEM"
}) {
  await poolConnect;

  await pool.request()
    .input("auditType", sql.NVarChar(50), auditType)
    .input("tableName", sql.NVarChar(128), tableName)
    .input("recordId", sql.NVarChar(50), recordId ? String(recordId) : null)
    .input("associatedValue", sql.NVarChar(200), associatedValue)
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
        VALUE_OF_ASSOCIATED_RECORD_ID,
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
        @associatedValue,
        @fieldName,
        @oldValue,
        @newValue,
        @actionType,
        @changedBy
      )
    `);
}
/**
 * @async @function updateLDAPConfig() updates the LDAP configuration in the database.
 * @param {Object} params - The parameters for updating the LDAP configuration
 * @param {string} params.LDAP_URL - The LDAP URL
 * @param {string} params.LDAP_DOMAIN - The LDAP domain
 * @param {string} params.LDAP_BASE_DN - The LDAP base DN
 * @param {string} params.LDAP_BIND_DN - The LDAP bind DN
 * @param {string} params.LDAP_BIND_PASSWORD - The LDAP bind password
 * @param {string} params.SITE_USER_ROLE - The site user role
 * @param {string} params.SITE_ADMIN_ROLE - The site admin role
 * @param {string} params.LDAP_USER_SYNC_BASE_DN - The LDAP user sync base DN
 * @param {string} params.LDAP_USER_SEARCH_FILTER - The LDAP user search filter
 * @param {string} params.MAETS_DMS_ADMIN_ROLE - The MAETS DMS admin role
 * @param {string} params.MAETS_DMS_USER_ROLE - The MAETS DMS user role
 * @param {string} params.UPDATED_BY - The user who updated the LDAP configuration
 * @returns {Object} The result of the update operation
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * RETRIEVE the existing LDAP configuration from the database
 * IF the existing configuration does not exist, THROW an error
 * DETERMINE which fields have changed and store them in an array
 * IF no fields have changed, RETURN an object indicating no update
 * EXECUTE the SQL query to update the LDAP configuration in the database
 * LOG the changes in the audit table for each changed field
 * RETURN an object indicating the update was successful and the changed fields
 */
export async function updateLDAPConfig({
  LDAP_URL,
  LDAP_DOMAIN,
  LDAP_BASE_DN,
  LDAP_BIND_DN,
  LDAP_BIND_PASSWORD,
  SITE_USER_ROLE,
  SITE_ADMIN_ROLE,
  LDAP_USER_SYNC_BASE_DN,
  LDAP_USER_SEARCH_FILTER,
    MAETS_DMS_ADMIN_ROLE,
    MAETS_DMS_USER_ROLE,
  UPDATED_BY
}) {
  await poolConnect;

  const updatedBy = UPDATED_BY || "SYSTEM";

  const existingResult = await pool.request()
    .input("Id", sql.Int, 1)
    .query(`
      SELECT TOP 1 *
      FROM dbo.Active_Directory_Settings
      WHERE Id = @Id
    `);

  const existing = existingResult.recordset[0];

  if (!existing) {
    throw new Error("Active Directory settings row not found.");
  }

  const changes = [];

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

  addChange("LDAP_URL", existing.LDAP_URL, LDAP_URL);
  addChange("LDAP_DOMAIN", existing.LDAP_DOMAIN, LDAP_DOMAIN);
  addChange("LDAP_BASE_DN", existing.LDAP_BASE_DN, LDAP_BASE_DN);
  addChange("LDAP_BIND_DN", existing.LDAP_BIND_DN, LDAP_BIND_DN);
  addChange("SITE_USER_ROLE", existing.SITE_USER_ROLE, SITE_USER_ROLE);
  addChange("SITE_ADMIN_ROLE", existing.SITE_ADMIN_ROLE, SITE_ADMIN_ROLE);
  addChange("LDAP_USER_SYNC_BASE_DN", existing.LDAP_USER_SYNC_BASE_DN, LDAP_USER_SYNC_BASE_DN);
  addChange("LDAP_USER_SEARCH_FILTER", existing.LDAP_USER_SEARCH_FILTER, LDAP_USER_SEARCH_FILTER);
  addChange("MAETS_DMS_ADMIN_ROLE", existing.MAETS_DMS_ADMIN_ROLE, MAETS_DMS_ADMIN_ROLE);
addChange("MAETS_DMS_USER_ROLE", existing.MAETS_DMS_USER_ROLE, MAETS_DMS_USER_ROLE);
  if (LDAP_BIND_PASSWORD) {
    changes.push({
      fieldName: "LDAP_BIND_PASSWORD",
      oldValue: "[PASSWORD CHANGED]",
      newValue: "[PASSWORD CHANGED]"
    });
  }

  if (changes.length === 0) {
    return {
      updated: false,
      changedFields: []
    };
  }

  await pool.request()
    .input("LDAP_URL", sql.NVarChar(500), LDAP_URL)
    .input("LDAP_DOMAIN", sql.NVarChar(500), LDAP_DOMAIN)
    .input("LDAP_BASE_DN", sql.NVarChar(500), LDAP_BASE_DN)
    .input("LDAP_BIND_DN", sql.NVarChar(500), LDAP_BIND_DN)
    .input("LDAP_BIND_PASSWORD", sql.NVarChar(500), LDAP_BIND_PASSWORD || null)
    .input("SITE_USER_ROLE", sql.NVarChar(100), SITE_USER_ROLE)
    .input("SITE_ADMIN_ROLE", sql.NVarChar(100), SITE_ADMIN_ROLE)
    .input("LDAP_USER_SYNC_BASE_DN", sql.NVarChar(500), LDAP_USER_SYNC_BASE_DN)
    .input("LDAP_USER_SEARCH_FILTER", sql.NVarChar(500), LDAP_USER_SEARCH_FILTER || null)
    .input("MAETS_DMS_ADMIN_ROLE", sql.NVarChar(500), MAETS_DMS_ADMIN_ROLE || null)
    .input("MAETS_DMS_USER_ROLE", sql.NVarChar(500), MAETS_DMS_USER_ROLE || null)
    .input("UPDATED_BY", sql.NVarChar(100), updatedBy)
    .query(`
      UPDATE dbo.Active_Directory_Settings
      SET
        LDAP_URL = @LDAP_URL,
        LDAP_DOMAIN = @LDAP_DOMAIN,
        LDAP_BASE_DN = @LDAP_BASE_DN,
        LDAP_BIND_DN = @LDAP_BIND_DN,
        LDAP_BIND_PASSWORD = ISNULL(@LDAP_BIND_PASSWORD, LDAP_BIND_PASSWORD),
        SITE_USER_ROLE = @SITE_USER_ROLE,
        SITE_ADMIN_ROLE = @SITE_ADMIN_ROLE,
        LDAP_USER_SYNC_BASE_DN = @LDAP_USER_SYNC_BASE_DN,
        LDAP_USER_SEARCH_FILTER = @LDAP_USER_SEARCH_FILTER,
        MAETS_DMS_ADMIN_ROLE = @MAETS_DMS_ADMIN_ROLE,
        MAETS_DMS_USER_ROLE = @MAETS_DMS_USER_ROLE,
        UPDATED_BY = @UPDATED_BY,
        UPDATED_AT = SYSDATETIME()
      WHERE Id = 1
    `);

  for (const change of changes) {
    await writeAudit({
      auditType: "SETTINGS",
      tableName: "Active_Directory_Settings",
      recordId: "1",
      fieldName: change.fieldName,
      oldValue: change.oldValue,
      newValue: change.newValue,
      actionType: "UPDATE",
      changedBy: updatedBy
    });
  }

  return {
    updated: true,
    changedFields: changes.map(change => change.fieldName)
  };
}
/**
 * @async @function getUserFromLDAP() retrieves a user from the LDAP database.
 * @param {string} username - The username of the LDAP user
 * @returns {Object|null} The LDAP user object or null if not found
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameters for the SQL query
 * EXECUTE the SQL query to retrieve the user from the LDAP database
 * RETURN the LDAP user object or null if not found
 */
async function getUserFromLDAP(username) {
  await poolConnect;

  const result = await pool.request()
    .input("username", sql.NVarChar(100), username)
    .query(`
      SELECT TOP 1 *
      FROM dbo.Users_From_LDAP
      WHERE AD_USERNAME = @username
    `);

  return result.recordset[0] || null;
}

async function createUserFromLDAP({
  username,
  displayName,
  email,
  userRoles,
  distinguishedName = "",
  givenName = "",
  surname = "",
  employeeID = "",
  department = "",
  managerDN = "",
  title = "",
  lastLogin = true,
  changedBy = "SYSTEM"
}) {
  await poolConnect;

  const rolesString = Array.isArray(userRoles)
    ? JSON.stringify(userRoles)
    : userRoles ?? null;

  const insertResult = await pool.request()
    .input("username", sql.NVarChar(100), cleanString(username))
.input("displayName", sql.NVarChar(200), cleanString(displayName) || cleanString(username))
.input("email", sql.NVarChar(100), cleanString(email))
.input("userRoles", sql.NVarChar(sql.MAX), rolesString)
.input("distinguishedName", sql.NVarChar(500), cleanString(distinguishedName))
.input("givenName", sql.NVarChar(100), cleanString(givenName))
.input("surname", sql.NVarChar(100), cleanString(surname))
.input("employeeID", sql.NVarChar(100), cleanString(employeeID))
.input("department", sql.NVarChar(150), cleanString(department))
.input("managerDN", sql.NVarChar(500), cleanString(managerDN))
.input("title", sql.NVarChar(150), cleanString(title))
    .input("lastLogin", sql.Bit, lastLogin ? 1 : 0)
    .query(`
      INSERT INTO dbo.Users_From_LDAP
      (
        AD_USERNAME,
        DISPLAY_NAME,
        EMAIL,
        USER_ROLES,
        DISTINGUISHED_NAME,
        GIVEN_NAME,
        SURNAME,
        EMPLOYEE_ID,
        DEPARTMENT,
        MANAGER_DN,
        TITLE,
        IS_ENABLED,
        LAST_AD_SYNC,
        LAST_LOGIN
      )
      OUTPUT INSERTED.*
      VALUES
      (
        @username,
        @displayName,
        @email,
        @userRoles,
        @distinguishedName,
        @givenName,
        @surname,
        @employeeID,
        @department,
        @managerDN,
        @title,
        1,
        SYSDATETIME(),
        CASE WHEN @lastLogin = 1 THEN SYSDATETIME() ELSE NULL END
      )
    `);

  const newUser = insertResult.recordset[0];

  await writeAudit({
    auditType: "AUTH",
    tableName: "Users_From_LDAP",
    recordId: newUser.Id,
    associatedValue: username,
    fieldName: "USER_CREATED",
    oldValue: null,
    newValue: `User ${username} created from LDAP`,
    actionType: "INSERT",
    changedBy
  });

  return newUser;
}
/**
 * @async @function updateUserInfoAndLoggedInTime() updates the user information and logged-in time in the LDAP database.
 * @param {Object} params - The parameters for updating the user information
 * @param {string} params.username - The username of the LDAP user
 * @param {string} params.displayName - The display name of the LDAP user
 * @param {string} params.email - The email of the LDAP user
 * @param {Array|string} params.userRoles - The roles of the LDAP user
 * @param {string} [params.distinguishedName] - The distinguished name of the LDAP user
 * @param {string} [params.givenName] - The given name of the LDAP user
 * @param {string} [params.surname] - The surname of the LDAP user
 * @param {string} [params.employeeID] - The employee ID of the LDAP user
 * @param {string} [params.department] - The department of the LDAP user
 * @param {string} [params.managerDN] - The manager DN of the LDAP user
 * @param {string} [params.title] - The title of the LDAP user
 * @param {string} [params.changedBy="SYSTEM"] - The user who updated the LDAP user information
 * @returns {Object} The updated LDAP user object
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * SPECIFY the input parameters for the SQL query
 * EXECUTE the SQL query to update the user information in the LDAP database
 * RETURN the updated LDAP user object
 */
async function updateUserInfoAndLoggedInTime({
  username,
  displayName,
  email,
  userRoles,
  distinguishedName = "",
  givenName = "",
  surname = "",
  employeeID = "",
  department = "",
  managerDN = "",
  title = "",
  changedBy = "SYSTEM"
}) {
  await poolConnect;

  const rolesString = Array.isArray(userRoles)
    ? JSON.stringify(userRoles)
    : userRoles ?? null;

  const existingResult = await pool.request()
    .input("username", sql.NVarChar(100), username)
    .query(`
      SELECT TOP 1 *
      FROM dbo.Users_From_LDAP
      WHERE AD_USERNAME = @username
    `);

  const user = existingResult.recordset[0];

  if (!user) {
    throw new Error("User not found in Users_From_LDAP");
  }

  const oldLastLogin = user.LAST_LOGIN ? user.LAST_LOGIN.toString() : null;
  const oldRoles = user.USER_ROLES ?? null;

  const updateResult = await pool.request()
  .input("username", sql.NVarChar(100), cleanString(username))
.input("displayName", sql.NVarChar(200), cleanString(displayName) || cleanString(username))
.input("email", sql.NVarChar(100), cleanString(email))
.input("userRoles", sql.NVarChar(sql.MAX), rolesString)
.input("distinguishedName", sql.NVarChar(500), cleanString(distinguishedName))
.input("givenName", sql.NVarChar(100), cleanString(givenName))
.input("surname", sql.NVarChar(100), cleanString(surname))
.input("employeeID", sql.NVarChar(100), cleanString(employeeID))
.input("department", sql.NVarChar(150), cleanString(department))
.input("managerDN", sql.NVarChar(500), cleanString(managerDN))
.input("title", sql.NVarChar(150), cleanString(title))
    .query(`
      UPDATE dbo.Users_From_LDAP
      SET
        DISPLAY_NAME = @displayName,
        EMAIL = @email,
        USER_ROLES = @userRoles,
        DISTINGUISHED_NAME = @distinguishedName,
        GIVEN_NAME = @givenName,
        SURNAME = @surname,
        EMPLOYEE_ID = @employeeID,
        DEPARTMENT = @department,
        MANAGER_DN = @managerDN,
        TITLE = @title,
        IS_ENABLED = 1,
        LAST_AD_SYNC = SYSDATETIME(),
        LAST_LOGIN = SYSDATETIME(),
        UPDATED_AT = SYSDATETIME()
      OUTPUT INSERTED.*
      WHERE AD_USERNAME = @username
    `);

  const updatedUser = updateResult.recordset[0];

  await writeAudit({
    auditType: "AUTH",
    tableName: "Users_From_LDAP",
    recordId: updatedUser.Id,
    associatedValue: username,
    fieldName: "LAST_LOGIN",
    oldValue: oldLastLogin,
    newValue: updatedUser.LAST_LOGIN?.toString() ?? null,
    actionType: "LOGIN",
    changedBy
  });

  if (oldRoles !== rolesString) {
    await writeAudit({
      auditType: "AUTH",
      tableName: "Users_From_LDAP",
      recordId: updatedUser.Id,
      associatedValue: username,
      fieldName: "USER_ROLES",
      oldValue: oldRoles,
      newValue: rolesString,
      actionType: "UPDATE",
      changedBy
    });
  }

  return updatedUser;
}
/**
 * @async @function upsertUserFromLDAPSync() upserts a user from LDAP synchronization.
 * @param {Object} params - The parameters for upserting the LDAP user
 * @param {string} params.username - The username of the LDAP user
 * @param {string} params.displayName - The display name of the LDAP user
 * @param {string} params.email - The email of the LDAP user
 * @param {Array|string} params.userRoles - The roles of the LDAP user
 * @param {string} [params.distinguishedName] - The distinguished name of the LDAP user
 * @param {string} [params.givenName] - The given name of the LDAP user
 * @param {string} [params.surname] - The surname of the LDAP user
 * @param {string} [params.employeeID] - The employee ID of the LDAP user
 * @param {string} [params.department] - The department of the LDAP user
 * @param {string} [params.managerDN] - The manager DN of the LDAP user
 * @param {string} [params.title] - The title of the LDAP user
 * @param {string} [params.changedBy="SYSTEM"] - The user who updated the LDAP user information
 * @returns {Object} The result of the upsert operation
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * RETRIEVE the existing LDAP user from the database
 * IF the user does not exist, CREATE a new LDAP user
 * ELSE, UPDATE the existing LDAP user
 * RETURN the result of the upsert operation
 */
async function upsertUserFromLDAPSync({
  username,
  displayName,
  email,
  userRoles,
  distinguishedName = "",
  givenName = "",
  surname = "",
  employeeID = "",
  department = "",
  managerDN = "",
  title = "",
  changedBy = "SYSTEM"
}) {
  await poolConnect;

  const existing = await getUserFromLDAP(username);

  const rolesString = Array.isArray(userRoles)
    ? JSON.stringify(userRoles)
    : userRoles ?? null;

  if (!existing) {
    const created = await createUserFromLDAP({
      username,
      displayName,
      email,
      userRoles,
      distinguishedName,
      givenName,
      surname,
      employeeID,
      department,
      managerDN,
      title,
      lastLogin: false,
      changedBy
    });

    return {
      action: "created",
      user: created
    };
  }

  const updateResult = await pool.request()
    .input("username", sql.NVarChar(100), cleanString(username))
.input("displayName", sql.NVarChar(200), cleanString(displayName) || cleanString(username))
.input("email", sql.NVarChar(100), cleanString(email))
.input("userRoles", sql.NVarChar(sql.MAX), rolesString)
.input("distinguishedName", sql.NVarChar(500), cleanString(distinguishedName))
.input("givenName", sql.NVarChar(100), cleanString(givenName))
.input("surname", sql.NVarChar(100), cleanString(surname))
.input("employeeID", sql.NVarChar(100), cleanString(employeeID))
.input("department", sql.NVarChar(150), cleanString(department))
.input("managerDN", sql.NVarChar(500), cleanString(managerDN))
.input("title", sql.NVarChar(150), cleanString(title))
    .query(`
      UPDATE dbo.Users_From_LDAP
      SET
        DISPLAY_NAME = @displayName,
        EMAIL = @email,
        USER_ROLES = @userRoles,
        DISTINGUISHED_NAME = @distinguishedName,
        GIVEN_NAME = @givenName,
        SURNAME = @surname,
        EMPLOYEE_ID = @employeeID,
        DEPARTMENT = @department,
        MANAGER_DN = @managerDN,
        TITLE = @title,
        IS_ENABLED = 1,
        LAST_AD_SYNC = SYSDATETIME(),
        UPDATED_AT = SYSDATETIME()
      OUTPUT INSERTED.*
      WHERE AD_USERNAME = @username
    `);

  return {
    action: "updated",
    user: updateResult.recordset[0]
  };
}
/**
 * @async @function disableUsersMissingFromLDAPSync() disables users missing from LDAP synchronization.
 * @param {Array} usernames - The usernames of the LDAP users
 * @param {string} [changedBy="SYSTEM"] - The user who updated the LDAP user information
 * @returns {number} The number of disabled LDAP users
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * RETRIEVE the existing LDAP users from the database
 * FOR each existing LDAP user
 *   IF the user is not in the provided usernames
 *     DISABLE the user
 *     WRITE an audit log
 * RETURN the number of disabled LDAP users
 */
async function disableUsersMissingFromLDAPSync(usernames, changedBy = "SYSTEM") {
  await poolConnect;

  const existingUsersResult = await pool.request().query(`
    SELECT Id, AD_USERNAME
    FROM dbo.Users_From_LDAP
    WHERE IS_ENABLED = 1
  `);

  const syncedNames = new Set(
    usernames.map(username => String(username).toLowerCase())
  );

  let disabled = 0;

  for (const dbUser of existingUsersResult.recordset) {
    if (!syncedNames.has(String(dbUser.AD_USERNAME).toLowerCase())) {
      await pool.request()
        .input("id", sql.Int, dbUser.Id)
        .query(`
          UPDATE dbo.Users_From_LDAP
          SET
            IS_ENABLED = 0,
            UPDATED_AT = SYSDATETIME()
          WHERE Id = @id
        `);

      disabled++;

      await writeAudit({
        auditType: "AUTH",
        tableName: "Users_From_LDAP",
        recordId: dbUser.Id,
        associatedValue: dbUser.AD_USERNAME,
        fieldName: "IS_ENABLED",
        oldValue: "1",
        newValue: "0",
        actionType: "LDAP_SYNC_DISABLED",
        changedBy
      });
    }
  }

  return disabled;
}
/**
 * @async @function syncAuthenticatedUser() synchronizes an authenticated user with LDAP.
 * @param {Object} params - The parameters for synchronizing the LDAP user
 * @param {string} params.username - The username of the LDAP user
 * @param {string} params.displayName - The display name of the LDAP user
 * @param {string} params.email - The email of the LDAP user
 * @param {Array|string} params.userRoles - The roles of the LDAP user
 * @param {string} [params.distinguishedName] - The distinguished name of the LDAP user
 * @param {string} [params.givenName] - The given name of the LDAP user
 * @param {string} [params.surname] - The surname of the LDAP user
 * @param {string} [params.employeeID] - The employee ID of the LDAP user
 * @param {string} [params.department] - The department of the LDAP user
 * @param {string} [params.managerDN] - The manager DN of the LDAP user
 * @param {string} [params.title] - The title of the LDAP user
 * @param {string} [params.changedBy="LOGIN"] - The user who updated the LDAP user information
 * @returns {Object} The synchronized LDAP user
 * Pseudocode:
 * WAIT for database connection pool to be ready
 * RETRIEVE the existing LDAP user from the database
 * IF the user does not exist, CREATE a new LDAP user
 * ELSE, UPDATE the existing LDAP user
 * RETURN the synchronized LDAP user
 */
async function syncAuthenticatedUser({
  username,
  displayName,
  email,
  userRoles,
  distinguishedName = "",
  givenName = "",
  surname = "",
  employeeID = "",
  department = "",
  managerDN = "",
  title = "",
  changedBy = "LOGIN"
}) {
  console.log("syncAuthenticatedUser received:", {
    username,
    displayName,
    email,
    userRoles
  });

  let dbUser = await getUserFromLDAP(username);

  if (!dbUser) {
    dbUser = await createUserFromLDAP({
      username,
      displayName,
      email,
      userRoles,
      distinguishedName,
      givenName,
      surname,
      employeeID,
      department,
      managerDN,
      title,
      lastLogin: true,
      changedBy
    });
  } else {
    dbUser = await updateUserInfoAndLoggedInTime({
      username,
      displayName,
      email,
      userRoles,
      distinguishedName,
      givenName,
      surname,
      employeeID,
      department,
      managerDN,
      title,
      changedBy
    });
  }

  return dbUser;
}
//.................................EXPORTS..............................................//
export {
  getLDAPConfig,
  getUserFromLDAP,
  createUserFromLDAP,
  updateUserInfoAndLoggedInTime,
  upsertUserFromLDAPSync,
  disableUsersMissingFromLDAPSync,
  syncAuthenticatedUser,
  getUsersFromLDAP
};