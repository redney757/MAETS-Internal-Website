import express from "express"
import session from "express-session";
import { poolConnect, pool } from "../Database/Client.js";
import { syncAllLDAPUsers } from "../API/ldapSync.js";
import { getLDAPConfig, updateLDAPConfig } from "../Database/Queries/LDAP.js";
import { encrypt, decrypt } from "../Utils/Crypto.js";

const router = express.Router();
export default router;




router.route("/").get( async (req, res) => {
  try {
    const config = await getLDAPConfig();
    const decryptedBindPassword = decrypt(config.LDAP_BIND_PASSWORD);
    if (!config) {
      return res.status(404).json({ error: "No settings found" });
    }

    res.json({
      LDAP_URL: config.LDAP_URL,
      LDAP_BASE_DN: config.LDAP_BASE_DN,
      LDAP_USER_SYNC_BASE_DN: config.LDAP_USER_SYNC_BASE_DN,
      LDAP_USER_SEARCH_FILTER: config.LDAP_USER_SEARCH_FILTER,
      MAETS_DMS_ADMIN_ROLE: config.MAETS_DMS_ADMIN_ROLE,
      MAETS_DMS_USER_ROLE: config.MAETS_DMS_USER_ROLE,
      LDAP_BIND_DN: config.LDAP_BIND_DN,
      SITE_USER_ROLE: config.SITE_USER_ROLE,
      SITE_ADMIN_ROLE: config.SITE_ADMIN_ROLE,
      LDAP_DOMAIN: config.LDAP_DOMAIN,
      LDAP_BIND_PASSWORD: decryptedBindPassword
    });
  } catch (err) {
    console.error("Failed to load settings:", err);
    res.status(500).json({ error: err.message });
  }
});
router.route("/").put( async (req, res) => {
  try {
    const {
      LDAP_URL,
      LDAP_BASE_DN,
      LDAP_USER_SYNC_BASE_DN,
      LDAP_USER_SEARCH_FILTER,
      MAETS_DMS_ADMIN_ROLE,
      MAETS_DMS_USER_ROLE,
      LDAP_BIND_DN,
      LDAP_BIND_PASSWORD,
      SITE_USER_ROLE,
      SITE_ADMIN_ROLE,
      LDAP_DOMAIN,
      UPDATED_BY
    } = req.body;



    if (
      !LDAP_URL ||
      !LDAP_BASE_DN ||
      !LDAP_BIND_DN ||
      !SITE_USER_ROLE ||
      !SITE_ADMIN_ROLE ||
      !LDAP_DOMAIN
    ) {
      return res.status(400).json({
        error: "All fields except password are required"
      });
    }

    let encryptedPassword;

    // ONLY encrypt if provided
    if (LDAP_BIND_PASSWORD) {
      encryptedPassword = encrypt(LDAP_BIND_PASSWORD);
    }


    await updateLDAPConfig({
      LDAP_URL,
      LDAP_BASE_DN,
      LDAP_USER_SYNC_BASE_DN,
      LDAP_USER_SEARCH_FILTER,
      MAETS_DMS_ADMIN_ROLE,
      MAETS_DMS_USER_ROLE,
      LDAP_BIND_DN,
      LDAP_BIND_PASSWORD: encryptedPassword,
      SITE_USER_ROLE,
      SITE_ADMIN_ROLE,
      LDAP_DOMAIN,
      UPDATED_BY
    });


    res.json({ message: "Settings updated" });

  } catch (err) {
    console.error("Failed to update settings:", err);
    res.status(500).json({ error: err.message });
  }
});

router.route("/ldap-users").get( async (req, res) => {
  try {
    await poolConnect;

    const result = await pool.request().query(`
      SELECT
        Id,
        AD_USERNAME,
        DISPLAY_NAME,
        EMAIL,
        USER_ROLES,
        CREATED_AT,
        LAST_LOGIN,
        UPDATED_AT,
        DISTINGUISHED_NAME,
        GIVEN_NAME,
        SURNAME,
        EMPLOYEE_ID,
        DEPARTMENT,
        MANAGER_DN,
        TITLE,
        IS_ENABLED,
        LAST_AD_SYNC
      FROM dbo.Users_From_LDAP
      ORDER BY IS_ENABLED DESC, DISPLAY_NAME ASC, AD_USERNAME ASC
    `);

    res.json(result.recordset);
  } catch (err) {
    console.error("Load LDAP users failed:", err);
    res.status(500).json({
      message: "Failed to load LDAP users.",
      error: err.message
    });
  }
});

router.route("/ldap-users/:id").get( async (req, res) => {
  try {
    await poolConnect;

    const userResult = await pool.request()
      .input("id", sql.Int, Number(req.params.id))
      .query(`
        SELECT TOP 1
          Id,
          AD_USERNAME,
          DISPLAY_NAME,
          EMAIL,
          USER_ROLES,
          CREATED_AT,
          LAST_LOGIN,
          UPDATED_AT,
          DISTINGUISHED_NAME,
          GIVEN_NAME,
          SURNAME,
          EMPLOYEE_ID,
          DEPARTMENT,
          MANAGER_DN,
          TITLE,
          IS_ENABLED,
          LAST_AD_SYNC
        FROM dbo.Users_From_LDAP
        WHERE Id = @id
      `);

    const ldapUser = userResult.recordset[0];

    if (!ldapUser) {
      return res.status(404).json({
        message: "LDAP user not found."
      });
    }

    const activeAssignmentsResult = await pool.request()
      .input("id", sql.Int, Number(req.params.id))
      .query(`
        SELECT
          ia.Id,
          ia.ASSET_ID,
          ia.USER_ID,
          ia.ASSIGNED_AT,
          ia.ASSIGNED_BY,
          ia.RETURNED_AT,
          ia.RETURNED_BY,
          ia.NOTES,
          a.ASSET_TAG,
          a.DEVICE_NAME,
          a.SERIAL_NUMBER,
          a.MANUFACTURER,
          a.MODEL,
          a.LICENSE_KEY,
          a.VENDOR,
          a.STATUS,
          a.LOCATION
        FROM dbo.Inventory_Assignments ia
        INNER JOIN dbo.Inventory_Assets a
          ON a.Id = ia.ASSET_ID
        WHERE ia.USER_ID = @id
          AND ia.RETURNED_AT IS NULL
        ORDER BY ia.ASSIGNED_AT DESC
      `);

    const assignmentHistoryResult = await pool.request()
      .input("id", sql.Int, Number(req.params.id))
      .query(`
        SELECT
          ia.Id,
          ia.ASSET_ID,
          ia.USER_ID,
          ia.ASSIGNED_AT,
          ia.ASSIGNED_BY,
          ia.RETURNED_AT,
          ia.RETURNED_BY,
          ia.NOTES,
          a.ASSET_TAG,
          a.DEVICE_NAME,
          a.SERIAL_NUMBER,
          a.MANUFACTURER,
          a.MODEL,
          a.LICENSE_KEY,
          a.VENDOR,
          a.STATUS,
          a.LOCATION
        FROM dbo.Inventory_Assignments ia
        INNER JOIN dbo.Inventory_Assets a
          ON a.Id = ia.ASSET_ID
        WHERE ia.USER_ID = @id
        ORDER BY ia.ASSIGNED_AT DESC
      `);

    res.json({
      user: ldapUser,
      activeAssignments: activeAssignmentsResult.recordset,
      assignmentHistory: assignmentHistoryResult.recordset
    });
  } catch (err) {
    console.error("Load LDAP user details failed:", err);
    res.status(500).json({
      message: "Failed to load LDAP user details.",
      error: err.message
    });
  }
});

router.route("/sync-ldap-users").post( async (req, res) => {
  try {
    const changedBy =
      req.session?.user?.username ||
      req.body?.changedBy ||
      "SYSTEM";

    const result = await syncAllLDAPUsers({
      changedBy
    });

    res.json({
      message: "LDAP user sync completed.",
      result
    });
  } catch (err) {
    console.error("LDAP user sync failed:", err);
    res.status(500).json({
      message: "LDAP user sync failed.",
      error: err.message
    });
  }
});