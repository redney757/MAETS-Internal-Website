// Import file system module for reading certificate files
import fs from "fs";

// Import LDAP client library for directory service communication
import { Client } from "ldapts";

// Import cryptographic utilities for decrypting sensitive credentials
// See: Crypto.js - //MainProjectFolder/Backend/Utils/Crypto.js in the README.md file
import { decrypt } from "../Utils/Crypto.js";

// Import LDAP database query functions for user synchronization
// See: LDAP.js - //MainProjectFolder/Backend/Database/Queries/LDAP.js in the README.md file
import {
  getLDAPConfig,
  upsertUserFromLDAPSync,
  disableUsersMissingFromLDAPSync
} from "../Database/Queries/LDAP.js";

/**
 * Normalize a value to an array format
 * @function normalizeArray(value) normalizes a given value to an array format.
 * @param {*} value the value to normalize
 * @returns {Array} of the normalized array value
 * Pseudocode:
 *   IF value is falsy
 *     RETURN empty array
 *   IF value is already an array
 *     RETURN value as-is
 *   ELSE
 *     RETURN value wrapped in an array
 */
function normalizeArray(value) {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

/**
 * Extract scalar value from LDAP entry field
 * @function ldapScalar(value) extracts a scalar value from an LDAP entry field, handling arrays and null/undefined values.
 * @param {*} value
 * @returns {String}
 * Pseudocode:
 *   IF value is an array
 *     RETURN first element or empty string
 *   IF value is null or undefined
 *     RETURN empty string
 *   ELSE
 *     CONVERT value to string and RETURN
 */
function ldapScalar(value) {
  if (Array.isArray(value)) return value[0] || "";
  if (value === null || value === undefined) return "";
  return String(value);
}

/**
 * Transform LDAP directory entry into normalized user object
 * @function normalizeUser(entry) normalizes an LDAP directory entry into a standard user object format.
 * @param {Object} entry - The LDAP directory entry to normalize.
 * @returns {Object} - The normalized user object.
 * Pseudocode:
 *   EXTRACT username from sAMAccountName field
 *   CONSTRUCT and RETURN user object with:
 *     - Basic credentials: username, displayName, email
 *     - Directory info: distinguishedName, givenName, surname
 *     - Organization: employeeID, department, title, managerDN
 *     - Membership: userRoles (array of group DNs)
 */
function normalizeUser(entry) {
  const username = ldapScalar(entry.sAMAccountName);

  return {
    username,
    displayName: ldapScalar(entry.cn) || username,
    email: ldapScalar(entry.mail),
    userRoles: normalizeArray(entry.memberOf),
    distinguishedName: ldapScalar(entry.distinguishedName),
    givenName: ldapScalar(entry.givenName),
    surname: ldapScalar(entry.sn),
    employeeID: ldapScalar(entry.employeeID),
    department: ldapScalar(entry.department),
    managerDN: ldapScalar(entry.manager),
    title: ldapScalar(entry.title)
  };
}

/**
 * Synchronize all LDAP users with the application database
 * @function syncAllLDAPUsers([changedBy="SYSTEM"]) synchronizes all users from the LDAP directory with the application database, creating, updating, or disabling users as necessary.
 * @param {Object} [options={}] - Optional parameters for the sync operation.
 * @param {string} [options.changedBy="SYSTEM"] - The username or identifier of the user initiating the sync (default: "SYSTEM").
 * @returns {Promise<Object>} - Summary of the synchronization results, including counts of created, updated, disabled, skipped users and any errors encountered.
 * Pseudocode:
 *   RETRIEVE LDAP configuration from database
 *   IF no configuration exists
 *     THROW error
 *   DECRYPT bind password using cryptographic utilities
 *   ESTABLISH LDAP client connection with:
 *     - Server URL from config
 *     - Root CA certificate for TLS verification
 *     - Connection timeouts (15 seconds)
 *   INITIALIZE sync summary counters (created, updated, disabled, skipped, errors)
 *   TRY
 *     BIND to LDAP server with admin credentials
 *     DETERMINE user base DN from config or fallback to default
 *     DETERMINE LDAP search filter from config or use default (filters for enabled user accounts)
 *     SEARCH LDAP directory with pagination (500 entries per page)
 *     SET total users found in summary
 *     FOR EACH user entry found in LDAP
 *       NORMALIZE entry to standard user object
 *       IF user has no username
 *         INCREMENT skipped counter and CONTINUE
 *       ATTEMPT to upsert (insert or update) user in database
 *         TRACK synced username
 *         INCREMENT appropriate counter (created or updated)
 *       ON ERROR
 *         LOG error with username and error message
 *     AFTER all users processed
 *       DISABLE users from database that were not found in LDAP
 *       RETURN summary with all statistics
 *   FINALLY
 *     DISCONNECT LDAP client (suppress any disconnect errors)
 */
export async function syncAllLDAPUsers({ changedBy = "SYSTEM" } = {}) {
  // Retrieve LDAP configuration from database
  const config = await getLDAPConfig();

  // Validate configuration exists
  if (!config) {
    throw new Error("LDAP configuration not found.");
  }

  // Decrypt the LDAP bind password using cryptographic utilities
  const decryptedBindPassword = decrypt(config.LDAP_BIND_PASSWORD);

  // Initialize LDAP client with connection parameters and TLS certificate
  const client = new Client({
    url: config.LDAP_URL,
    tlsOptions: {
      ca: [fs.readFileSync("/home/admin/InternalWeb/MAETS-Internal-Website/Backend/certs/MAETS-AD19-ROOT-CA.cer")]
    },
    timeout: 15000,
    connectTimeout: 15000
  });

  // Initialize summary object to track sync results
  const summary = {
    created: 0,
    updated: 0,
    disabled: 0,
    skipped: 0,
    totalFromLDAP: 0,
    errors: []
  };

  // Array to track usernames successfully synced for later cleanup
  const syncedUsernames = [];

  try {
    // Authenticate to LDAP directory with admin credentials
    await client.bind(config.LDAP_BIND_DN, decryptedBindPassword);

    // Determine the base DN for user search (use custom DN or default)
    const userSyncBaseDN =
      config.LDAP_USER_SYNC_BASE_DN || config.LDAP_BASE_DN;

    // Determine the LDAP search filter (use custom filter or default)
    // Default filter searches for: person objects, users, with active account status
    const ldapUserSearchFilter =
      config.LDAP_USER_SEARCH_FILTER ||
      "(&(objectCategory=person)(objectClass=user)(sAMAccountName=*)(!(userAccountControl:1.2.840.113556.1.4.803:=2)))";

    // Execute LDAP search with pagination
    const { searchEntries } = await client.search(userSyncBaseDN, {
      scope: "sub",
      filter: ldapUserSearchFilter,
      attributes: [
        "sAMAccountName",
        "cn",
        "mail",
        "memberOf",
        "distinguishedName",
        "givenName",
        "sn",
        "employeeID",
        "department",
        "manager",
        "title"
      ],
      paged: {
        pageSize: 500
      }
    });

    // Record total number of users found in LDAP
    summary.totalFromLDAP = searchEntries.length;

    // Process each user entry from LDAP
    for (const entry of searchEntries) {
      // Normalize LDAP entry to standard user object
      const user = normalizeUser(entry);

      // Skip entries without username
      if (!user.username) {
        summary.skipped++;
        continue;
      }

      try {
        // Upsert user to database (insert if new, update if exists)
        const result = await upsertUserFromLDAPSync({
          ...user,
          changedBy
        });

        // Track synced username for later cleanup
        syncedUsernames.push(user.username);

        // Increment appropriate counter based on operation result
        if (result.action === "created") summary.created++;
        if (result.action === "updated") summary.updated++;
      } catch (err) {
        // Log error with username and error message
        summary.errors.push({
          username: user.username,
          error: err.message
        });
      }
    }

    // Disable users in database that were not found in current LDAP sync
    summary.disabled = await disableUsersMissingFromLDAPSync(
      syncedUsernames,
      changedBy
    );

    // Return summary with all statistics
    return summary;
  } finally {
    // Ensure LDAP client disconnects even if errors occur
    await client.unbind().catch(() => {});
  }
}