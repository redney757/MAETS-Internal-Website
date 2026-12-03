
import express from "express";
import { Client as LDAPClient } from "ldapts";
import { listPermissionMappings, createPermissionMapping, deletePermissionMapping } from "../Database/Queries/Permissions.js";
import { randomBytes, timingSafeEqual } from "node:crypto";
import {
    getAuthenticationProviders,
    getAuthenticationPolicy,
    getProviderConfiguration,
    getLocalAdministratorStatus,
    initializeLocalAdministrator,
    getLocalAdministrator,
    updateLocalAdministratorPassword,
    saveProviderConfiguration,
    getProviderConfigurationForValidation,
    setAuthenticationProviderEnabled,
    markProviderVerified,
    saveAuthenticationPolicy
} from "../Database/Queries/Authentication.js";

import { hashLocalAdminPassword, verifyLocalAdminPassword } from "../Auth/localAdmin.js";
import { validateADFS, validateAD } from "../Auth/providerValidation.js";
const router = express.Router();

// Active Directory SID encoded as S-1-authority-subauthority...
function sidFromLDAP(value) {
    if (typeof value === "string" && /^S-1-\d+(?:-\d+)+$/.test(value)) return value;
    const bytes = Buffer.isBuffer(value) ? value :
        value instanceof Uint8Array ? Buffer.from(value) : null;
    if (!bytes || bytes.length < 8) return null;
    const count = bytes[1];
    if (bytes.length !== 8 + count * 4 || bytes[0] !== 1) return null;
    let authority = 0;
    for (let i = 2; i < 8; i++) authority = authority * 256 + bytes[i];
    let sid = `S-1-${authority}`;
    for (let i = 0; i < count; i++) sid += `-${bytes.readUInt32LE(8 + i * 4)}`;
    return sid;
}

function escapeLDAPFilter(value) {
    return value.replace(/[\\*()\x00]/g, c => `\\${c.charCodeAt(0).toString(16).padStart(2, "0")}`);
}


// All authentication settings require an authenticated administrator.
async function requireAdministrator(req, res, next) {
    try {
        const user = req.session?.user;

        if (!user) {
            return res.status(401).json({
                message: "Authentication required"
            });
        }

        if (user.authProvider === "LOCAL" && user.isLocalAdministrator === true) {
            return next();
        }
        // Authorize AD/AD FS users using the V2 permissions resolved at login.
        // Never infer administrative access from legacy LDAP role names.
        if (!Array.isArray(user.permissions) || !user.permissions.includes("int.settings.edit")) {
            return res.status(403).json({
                message: "Administrator permission required"
            });
        }

        next();
    } catch (error) {
        next(error);
    }
}

router.use(requireAdministrator);

// Get available authentication providers
router.get("/providers", async (req, res, next) => {
    try {
        const providers = await getAuthenticationProviders();
        res.json(providers);
    } catch (error) {
        next(error);
    }
});

// Get current authentication policy
router.get("/policy", async (req, res, next) => {
    try {
        const policy = await getAuthenticationPolicy();
        res.json(policy);
    } catch (error) {
        next(error);
    }
});

// Get an individual provider's configuration,
// excluding encrypted secrets.
router.get("/providers/:providerCode/configuration", async (req, res, next) => {
    try {
        const providerCode = req.params.providerCode.toUpperCase();

        if (!["AD", "ADFS"].includes(providerCode)) {
            return res.status(400).json({
                message: "Unsupported provider"
            });
        }

        const configuration =
            await getProviderConfiguration(providerCode);

        res.json(configuration);
    } catch (error) {
        next(error);
    }
});

/**
 * Return Local Administrator setup status.
 * Does not expose the username or password hash.
 */
router.get("/local-admin/status", async (req, res, next) => {
    try {
        const status = await getLocalAdministratorStatus();
        res.json(status);
    } catch (error) {
        next(error);
    }
});

/**
 * Issue a CSRF token for administrator configuration changes.
 */
router.get("/csrf-token", (req, res, next) => {
    req.session.authenticationSettingsCsrf =
        randomBytes(32).toString("hex");

    req.session.save(error => {
        if (error) return next(error);

        res.set("Cache-Control", "no-store");
        res.json({
            csrfToken: req.session.authenticationSettingsCsrf
        });
    });
});

/**
 * Protect authentication configuration changes.
 */
function requireSettingsWriteProtection(req, res, next) {
    const origin = req.get("Origin");
    const submittedToken = req.get("X-CSRF-Token");
    const expectedToken = req.session?.authenticationSettingsCsrf;

    if (origin !== "https://intweb.maets.net") {
        return res.status(403).json({
            message: "Invalid request origin"
        });
    }

    if (!req.is("application/json")) {
        return res.status(415).json({
            message: "JSON request required"
        });
    }

    if (
        typeof submittedToken !== "string" ||
        typeof expectedToken !== "string" ||
        !/^[a-f0-9]{64}$/.test(submittedToken) ||
        !/^[a-f0-9]{64}$/.test(expectedToken)
    ) {
        return res.status(403).json({
            message: "Invalid CSRF token"
        });
    }

    const submitted = Buffer.from(submittedToken, "hex");
    const expected = Buffer.from(expectedToken, "hex");

    if (!timingSafeEqual(submitted, expected)) {
        return res.status(403).json({
            message: "Invalid CSRF token"
        });
    }

    next();
}

/**
 * Initialize the single Local Administrator.
 *
 * Requires an existing authenticated site administrator.
 * Existing accounts cannot be replaced through this endpoint.
 */
router.post(
    "/local-admin/initialize",
    requireSettingsWriteProtection,
    async (req, res, next) => {
        try {
            const { username, password } = req.body ?? {};

            if (
                typeof username !== "string" ||
                username.trim().length < 1 ||
                username.trim().length > 100 ||
                typeof password !== "string" ||
                password.length < 12 ||
                Buffer.byteLength(password, "utf8") > 1024
            ) {
                return res.status(400).json({
                    message: "Invalid username or password. Password must be at least 12 characters."
                });
            }

            const status = await getLocalAdministratorStatus();

            if (status.isConfigured) {
                return res.status(409).json({
                    message: "Local Administrator already initialized"
                });
            }

            const passwordHash =
                await hashLocalAdminPassword(password);

            const result = await initializeLocalAdministrator(
                username,
                passwordHash
            );

            // Invalidate the token after successful initialization.
            delete req.session.authenticationSettingsCsrf;

            req.session.save(error => {
                if (error) return next(error);

                res.status(201).json({
                    message: "Local Administrator initialized successfully",
                    username: result.username
                });
            });
        } catch (error) {
            if (error.number === 50001) {
                return res.status(409).json({
                    message: "Local Administrator already initialized"
                });
            }

            next(error);
        }
    }
);

router.put(
    "/providers/AD/configuration",
    requireSettingsWriteProtection,
    async (req, res, next) => {
        try {
            const allowedFields = [
                "LDAP_URL",
                "LDAP_DOMAIN",
                "LDAP_BASE_DN",
                "LDAP_BIND_DN",
                "LDAP_BIND_PASSWORD"
            ];

            const updates = req.body;

            if (
                !updates ||
                typeof updates !== "object" ||
                Array.isArray(updates) ||
                Object.keys(updates).length === 0
            ) {
                return res.status(400).json({
                    message: "Invalid Active Directory configuration"
                });
            }

            for (const [field, value] of Object.entries(updates)) {
                if (
                    !allowedFields.includes(field) ||
                    typeof value !== "string"
                ) {
                    return res.status(400).json({
                        message: "Invalid configuration field"
                    });
                }
            }

            await saveProviderConfiguration("AD", updates);

            res.json({
                success: true,
                message: "Active Directory configuration saved. Connection testing is required before activation."
            });
        } catch (error) {
            next(error);
        }
    }
);


router.post(
    "/providers/AD/test",
    requireSettingsWriteProtection,
    async (req, res) => {
        try {
            const fields = [
                "LDAP_URL",
                "LDAP_DOMAIN",
                "LDAP_BASE_DN",
                "LDAP_BIND_DN",
                "LDAP_BIND_PASSWORD"
            ];

            const input = req.body;

            if (
                !input ||
                typeof input !== "object" ||
                Array.isArray(input) ||
                Object.keys(input).some(key => !fields.includes(key)) ||
                Object.values(input).some(value => typeof value !== "string")
            ) {
                return res.status(400).json({
                    message: "Invalid Active Directory configuration."
                });
            }

            const saved =
                await getProviderConfigurationForValidation("AD");

            const configuration = {
                LDAP_URL: input.LDAP_URL ?? saved.LDAP_URL,
                LDAP_DOMAIN: input.LDAP_DOMAIN ?? saved.LDAP_DOMAIN,
                LDAP_BASE_DN: input.LDAP_BASE_DN ?? saved.LDAP_BASE_DN,
                LDAP_BIND_DN: input.LDAP_BIND_DN ?? saved.LDAP_BIND_DN,
                LDAP_BIND_PASSWORD:
                    input.LDAP_BIND_PASSWORD || saved.LDAP_BIND_PASSWORD
            };

            const result = await validateAD(configuration);

            res.json({
                success: true,
                provider: "AD",
                valid: result.valid,
                message: result.message
            });
        } catch (error) {
            console.error(
                "[Authentication] AD connection test failed:",
                error.message
            );

            res.status(422).json({
                success: false,
                provider: "AD",
                valid: false,
                message: "Active Directory connection test failed."
            });
        }
    }
);

router.put(
    "/providers/ADFS/configuration",
    requireSettingsWriteProtection,
    async (req, res, next) => {
        try {
            const allowedFields = [
                "ADFS_ISSUER",
                "ADFS_CLIENT_ID",
                "ADFS_CLIENT_SECRET",
                "ADFS_REDIRECT_URI",
                "ADFS_POST_LOGOUT_REDIRECT_URI"
            ];

            const updates = req.body;

            if (
                !updates ||
                typeof updates !== "object" ||
                Array.isArray(updates) ||
                Object.keys(updates).length === 0 ||
                Object.keys(updates).some(
                    key => !allowedFields.includes(key)
                ) ||
                Object.values(updates).some(
                    value => typeof value !== "string"
                )
            ) {
                return res.status(400).json({
                    message: "Invalid AD FS configuration."
                });
            }

            await saveProviderConfiguration("ADFS", updates);

            res.json({
                success: true,
                message:
                    "AD FS configuration saved. Authentication verification is required before activation."
            });
        } catch (error) {
            next(error);
        }
    }
);

router.post(
    "/providers/ADFS/test",
    requireSettingsWriteProtection,
    async (req, res) => {
        try {
            const allowedFields = [
                "ADFS_ISSUER",
                "ADFS_CLIENT_ID",
                "ADFS_CLIENT_SECRET",
                "ADFS_REDIRECT_URI",
                "ADFS_POST_LOGOUT_REDIRECT_URI"
            ];

            const input = req.body;

            if (
                !input ||
                typeof input !== "object" ||
                Array.isArray(input) ||
                Object.keys(input).some(
                    key => !allowedFields.includes(key)
                ) ||
                Object.values(input).some(
                    value => typeof value !== "string"
                )
            ) {
                return res.status(400).json({
                    message: "Invalid AD FS configuration."
                });
            }

            const saved =
                await getProviderConfigurationForValidation("ADFS");

            const configuration = {
                ADFS_ISSUER:
                    input.ADFS_ISSUER ?? saved.ADFS_ISSUER,

                ADFS_CLIENT_ID:
                    input.ADFS_CLIENT_ID ?? saved.ADFS_CLIENT_ID,

                ADFS_CLIENT_SECRET:
                    input.ADFS_CLIENT_SECRET ||
                    saved.ADFS_CLIENT_SECRET,

                ADFS_REDIRECT_URI:
                    input.ADFS_REDIRECT_URI ??
                    saved.ADFS_REDIRECT_URI,

                ADFS_POST_LOGOUT_REDIRECT_URI:
                    input.ADFS_POST_LOGOUT_REDIRECT_URI ??
                    saved.ADFS_POST_LOGOUT_REDIRECT_URI
            };

            const result = await validateADFS(configuration);

            res.json({
                success: true,
                provider: "ADFS",
                valid: result.valid,
                message: result.message
            });
        } catch (error) {
            console.error(
                "[Authentication] AD FS discovery test failed:",
                error.message
            );

            res.status(422).json({
                success: false,
                provider: "ADFS",
                valid: false,
                message:
                    "AD FS discovery test failed. Check the server logs for details."
            });
        }
    }
);




// Enabling a provider validates its saved configuration; no separate Verify action.
router.put("/providers/:code/enabled", requireSettingsWriteProtection, async (req, res) => {
    const code = String(req.params.code || "").toUpperCase();
    const enabled = req.body?.enabled;
    try {
        if (!["LOCAL", "AD", "ADFS"].includes(code) || typeof enabled !== "boolean") {
            return res.status(400).json({ message: "Invalid provider or enabled state" });
        }
        if (enabled && code !== "LOCAL") {
            const saved = await getProviderConfigurationForValidation(code);
            const result = code === "AD" ? await validateAD(saved) : await validateADFS(saved);
            if (!result.valid) throw new Error("Connection test failed");
            // AD FS discovery alone does not authenticate the client secret;
            // full OIDC login was tested during the migration.
            await markProviderVerified(code);
        }
        const result = await setAuthenticationProviderEnabled(code, enabled);
        res.json(result);
    } catch (error) {
        console.error("[Authentication] Provider update:", error.message);
        res.status(400).json({ message: error.message || "Unable to update provider" });
    }
});

router.post("/local-admin/test", requireSettingsWriteProtection, async (req, res) => {
    const password = req.body?.password;
    if (typeof password !== "string" || Buffer.byteLength(password, "utf8") > 1024) {
        return res.status(400).json({ message: "Invalid password" });
    }
    try {
        const account = await getLocalAdministrator();
        const valid = account && await verifyLocalAdminPassword(password, account.PasswordHash);
        if (!valid) return res.status(403).json({ message: "Incorrect administrator password" });
        res.json({ valid: true });
    } catch (error) {
        res.status(500).json({ message: "Unable to verify password" });
    }
});

router.put("/local-admin/password", requireSettingsWriteProtection, async (req, res) => {
    const { currentPassword, newPassword } = req.body ?? {};
    if (typeof currentPassword !== "string" || typeof newPassword !== "string" ||
        newPassword.length < 12 || Buffer.byteLength(newPassword, "utf8") > 1024) {
        return res.status(400).json({ message: "Invalid password information" });
    }
    try {
        const account = await getLocalAdministrator();
        if (!account || !(await verifyLocalAdminPassword(currentPassword, account.PasswordHash))) {
            return res.status(403).json({ message: "Current administrator password is incorrect" });
        }
        const hash = await hashLocalAdminPassword(newPassword);
        const updated = await updateLocalAdministratorPassword(account.PasswordHash, hash);
        if (!updated) return res.status(409).json({ message: "Password changed concurrently; retry" });
        res.json({ message: "Local Administrator password changed" });
    } catch (error) {
        console.error("[Authentication] Password update failed:", error.message);
        res.status(500).json({ message: "Unable to change password" });
    }
});

router.put("/policy",requireSettingsWriteProtection,async(req,res)=>{
    try{
        const {primary,secondary,failover}=req.body||{};
        const result=await saveAuthenticationPolicy(primary,secondary??null,failover);
        res.json(result);
    }catch(e){res.status(400).json({message:e.message});}
});


// Permission mapping administration. Uses the same admin session + CSRF guard as authentication settings.
router.get("/permissions", async (req, res, next) => {
    try {
        res.set("Cache-Control", "no-store");
        res.json(await listPermissionMappings());
    } catch (error) { next(error); }
});

router.get("/permissions/ad-groups", async (req, res) => {
    const query = String(req.query.q ?? "").trim();
    if (query.length < 2 || query.length > 80) {
        return res.status(400).json({message: "Enter between 2 and 80 characters to search AD groups."});
    }
    let client;
    try {
        const config = await getProviderConfigurationForValidation("AD");
        if (!["LDAP_URL", "LDAP_BASE_DN", "LDAP_BIND_DN", "LDAP_BIND_PASSWORD"].every(k => config[k])) {
            return res.status(409).json({message: "Configure the AD connection in Settings before searching groups."});
        }
        const url = new URL(config.LDAP_URL);
        if (url.protocol !== "ldaps:") {
            return res.status(409).json({message: "An LDAPS connection is required to search groups."});
        }
        client = new LDAPClient({url: url.toString(), timeout: 6000, connectTimeout: 5000});
        await client.bind(config.LDAP_BIND_DN, config.LDAP_BIND_PASSWORD);
        const term = escapeLDAPFilter(query);
        const result = await client.search(config.LDAP_BASE_DN, {
            scope: "sub",
            filter: `(&(objectCategory=group)(|(cn=*${term}*)(sAMAccountName=*${term}*)))`,
            attributes: ["cn", "sAMAccountName", "objectSid"],
            sizeLimit: 30,
            timeLimit: 6
        });
        const groups = result.searchEntries.map(entry => ({
            name: String(entry.cn ?? entry.sAMAccountName ?? ""),
            sid: sidFromLDAP(entry.objectSid)
        })).filter(g => g.name && g.sid);
        res.set("Cache-Control", "no-store");
        res.json(groups);
    } catch (error) {
        console.error("AD group search failed:", error.message);
        res.status(503).json({message: "Could not search Active Directory groups. Verify the saved LDAPS connection."});
    } finally {
        if (client) await client.unbind().catch(() => {});
    }
});

router.post("/permissions/mappings", requireSettingsWriteProtection, async (req, res, next) => {
    const {permissionKey, groupSID, groupName} = req.body ?? {};
    if (typeof permissionKey !== "string" || typeof groupSID !== "string" || typeof groupName !== "string" ||
        !/^[a-z][a-z0-9_.-]{2,127}$/.test(permissionKey) ||
        !/^S-1-\d+(?:-\d+)+$/.test(groupSID) || groupSID.length > 184 ||
        !groupName.trim() || groupName.length > 256) {
        return res.status(400).json({message: "Invalid permission or Active Directory group."});
    }
    try {
        // Verify SID against the directory rather than trusting a client-supplied group identity.
        const config = await getProviderConfigurationForValidation("AD");
        if (!["LDAP_URL", "LDAP_BASE_DN", "LDAP_BIND_DN", "LDAP_BIND_PASSWORD"].every(k => config[k])) {
            return res.status(409).json({message: "The AD connection must be configured."});
        }
        if (new URL(config.LDAP_URL).protocol !== "ldaps:") {
            return res.status(409).json({message: "LDAPS is required."});
        }
        let client;
        try {
            client = new LDAPClient({url: config.LDAP_URL, timeout: 6000, connectTimeout: 5000});
            await client.bind(config.LDAP_BIND_DN, config.LDAP_BIND_PASSWORD);
            // Resolve the selected directory group by name, then compare its SID.
            // This avoids AD/LDAP binary objectSid filter interoperability issues,
            // while never trusting a client-supplied name or SID on its own.
            const escapedName = escapeLDAPFilter(groupName.trim());
            const result = await client.search(config.LDAP_BASE_DN, {
                scope: "sub",
                filter: `(&(objectCategory=group)(|(cn=${escapedName})(sAMAccountName=${escapedName})))`,
                attributes: ["cn", "sAMAccountName", "objectSid"],
                sizeLimit: 100,
                timeLimit: 6
            });
            const group = result.searchEntries.find(entry => sidFromLDAP(entry.objectSid) === groupSID);
            if (!group) return res.status(400).json({message: "That AD security group could not be verified."});
            const mapping = await createPermissionMapping(permissionKey,groupSID,String(group.cn || group.sAMAccountName || groupName));
            return res.status(201).json(mapping);
        } finally { if(client) await client.unbind().catch(() => {}); }
    } catch (error) {
        if (error.code === "PERMISSION_NOT_FOUND") return res.status(400).json({message:error.message});
        if (error.number === 2627 || error.number === 2601) return res.status(409).json({message:"That mapping already exists."});
        next(error);
    }
});

router.delete("/permissions/mappings/:id", requireSettingsWriteProtection, async (req, res, next) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({message:"Invalid mapping ID."});
    try {
        if (!await deletePermissionMapping(id)) return res.status(404).json({message:"Mapping not found."});
        res.status(204).end();
    } catch (error) { next(error); }
});

export default router;
