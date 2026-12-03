

// Import file system module for reading certificate files
import fs from "fs";

// Import LDAP client library for directory service communication
import { Client } from "ldapts";
// Import cryptographic utilities for decrypting sensitive credentials
// See: Crypto.js - //MainProjectFolder/Backend/Utils/Crypto.js in the README.md file


// Import LDAP database query functions for user synchronization
// See: LDAP.js - //MainProjectFolder/Backend/Database/Queries/LDAP.js in the README.md file

import {
  getProviderConfigurationForValidation
} from "../Database/Queries/Authentication.js";

/**
 * Extracts a scalar value from an LDAP entry field, handling arrays and null/undefined values.
 * This utility function normalizes LDAP directory entry field values to single string values.
 * LDAP entries may return values as arrays, null, undefined, or primitive types; this function
 * ensures a consistent scalar string output regardless of input type.
 * 
 * @function ldapScalar
 * @param {*} value - The value to extract and normalize. Can be an array, string, number, null, undefined, or any other type.
 * @returns {String} - A string representation of the value. Returns the first element if value is an array,
 *                     an empty string if value is null or undefined, or the string conversion of the value otherwise.
 * 
 * @example
 * ldapScalar(['John', 'Doe']); // Returns 'John'
 * ldapScalar([]);               // Returns ''
 * ldapScalar(null);             // Returns ''
 * ldapScalar(undefined);        // Returns ''
 * ldapScalar('test');           // Returns 'test'
 * ldapScalar(123);              // Returns '123'
 */
function ldapScalar(value) {
  if (Array.isArray(value)) return value[0] || "";
  if (value === null || value === undefined) return "";
  return String(value);
}
/**
 * Normalize a value to an array format
 * @function normalizeArray(value) normalizes a given value to an array format.
 * @param {*} value value to normalize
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
 * Transform LDAP directory entry into normalized user object
 * @function getLDAPUserDetails(username) retrieves and normalizes user details from an LDAP directory based on the provided username.
 * @param {string} username - The username of the LDAP user to retrieve.
 * @returns {Promise<Object>} - A promise that resolves to the normalized user object.
 * @param {Object} entry - The LDAP directory entry to normalize.
 * @returns {Promise<Object>} - The normalized user object.
 * @throws {Error} - If the user is not found or if there is an error during LDAP operations.
 * Pseudocode:
 *  RETRIEVE LDAP configuration from database
 *  DECRYPT LDAP bind password
 *  CREATE LDAP client with URL and TLS options
 * CREATE constant to extract the username from the LDAP entry as a scalar value.
 * CREATE constant to set a new Client instance with the LDAP URL and TLS options, including the CA certificate read from the specified file path.
 * SET a timeout of 5000 milliseconds and a connectTimeout of 10000 milliseconds for the LDAP client.
 */
export async function getLDAPUserDetails(username) {
  const config = await getProviderConfigurationForValidation("AD");
  if (!["LDAP_URL","LDAP_BASE_DN","LDAP_BIND_DN","LDAP_BIND_PASSWORD"]
      .every(key => typeof config[key] === "string" && config[key])) {
    throw new Error("Database Active Directory configuration is incomplete");
  }
  const decryptedBindPassword = config.LDAP_BIND_PASSWORD;

  const cleanUsername = ldapScalar(username);
  if (!cleanUsername || cleanUsername.length > 256) throw new Error("Invalid AD username");
  const escapedUsername = cleanUsername.replace(/[\\*()\x00]/g, character =>
    `\\${character.charCodeAt(0).toString(16).padStart(2, "0")}`
  );

  const client = new Client({
    url: config.LDAP_URL,
    tlsOptions: {
      ca: [
        fs.readFileSync(
          "/home/admin/InternalWeb/MAETS-Internal-Website/Backend/certs/MAETS-AD19-ROOT-CA.cer"
        )
      ]
    },
    timeout: 5000,
    connectTimeout: 10000
  });
  /**
   * Pseudocode:
   *   TRY
   *     BIND to the LDAP server using the configured bind DN and decrypted password
   *     SEARCH for the user entry in the LDAP directory using the base DN, filter, and attributes
   *     IF no entries found
   *       THROW "User not found" error
   *     ELSE
   *       EXTRACT user details from the first search entry
   *       RETURN normalized user object with username, displayName, email, groups, dn, givenName, sn, employeeID, department, manager, title
   *   CATCH any errors during binding or searching
   *     LOG the error and RE-THROW it
   *   FINALLY
   *     UNBIND from the LDAP server to clean up resources
   */
  try {
   

    await client.bind(config.LDAP_BIND_DN, decryptedBindPassword);
    
    const { searchEntries } = await client.search(config.LDAP_BASE_DN, {
      scope: "sub",
      filter: `(sAMAccountName=${escapedUsername})`,
      attributes: [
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
      ]
    });

    if (!searchEntries.length) {
      throw new Error("User not found");
    }

    // console.log("LDAP search successful, user found:", searchEntries[0]);

    const user = searchEntries[0];

    return {
      username: cleanUsername,
      displayName: ldapScalar(user.cn) || cleanUsername,
      email: ldapScalar(user.mail),
      groups: normalizeArray(user.memberOf),
      dn: ldapScalar(user.distinguishedName),
      givenName: ldapScalar(user.givenName),
      sn: ldapScalar(user.sn),
      employeeID: ldapScalar(user.employeeID),
      department: ldapScalar(user.department),
      manager: ldapScalar(user.manager),
      title: ldapScalar(user.title)
    };
  } catch (err) {
    console.error("LDAP LOOKUP ERROR:", err);
    throw err;
  } finally {
    await client.unbind().catch(() => {});
  }
}