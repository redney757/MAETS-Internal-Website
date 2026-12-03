import { getDatabase, sql } from "../../Core/Database/connection.js";
import { encryptSecret, decryptSecret } from "../../Core/Security/encryption.js";

const PROVIDER_FIELDS = {
    AD: {
        normal: ["LDAP_URL", "LDAP_DOMAIN", "LDAP_BASE_DN", "LDAP_BIND_DN"],
        secret: ["LDAP_BIND_PASSWORD"]
    },
    ADFS: {
        normal: ["ADFS_ISSUER", "ADFS_CLIENT_ID", "ADFS_REDIRECT_URI", "ADFS_POST_LOGOUT_REDIRECT_URI"],
        secret: ["ADFS_CLIENT_SECRET"]
    }
};

export async function getAuthenticationProviders() {
    const pool = await getDatabase();
    const result = await pool.request().query(`
        SELECT Id, ProviderCode, DisplayName, IsEnabled, IsConfigured, UpdatedAt
        FROM dbo.AuthenticationProviders ORDER BY Id
    `);
    return result.recordset;
}

export async function getAuthenticationProvider(providerCode) {
    const pool = await getDatabase();
    const result = await pool.request()
        .input("ProviderCode", sql.NVarChar(20), providerCode)
        .query(`
            SELECT Id, ProviderCode, DisplayName, IsEnabled, IsConfigured, UpdatedAt
            FROM dbo.AuthenticationProviders WHERE ProviderCode = @ProviderCode
        `);
    return result.recordset[0] ?? null;
}

export async function getAuthenticationPolicy() {
    const pool = await getDatabase();
    const result = await pool.request().query(`
        SELECT policy.Id, policy.PrimaryProviderId,
            primaryProvider.ProviderCode AS PrimaryProvider,
            policy.SecondaryProviderId,
            secondaryProvider.ProviderCode AS SecondaryProvider,
            policy.FailoverEnabled, policy.UpdatedAt
        FROM dbo.AuthenticationPolicy AS policy
        INNER JOIN dbo.AuthenticationProviders AS primaryProvider
            ON policy.PrimaryProviderId = primaryProvider.Id
        LEFT JOIN dbo.AuthenticationProviders AS secondaryProvider
            ON policy.SecondaryProviderId = secondaryProvider.Id
        WHERE policy.Id = 1
    `);
    return result.recordset[0] ?? null;
}

export async function getProviderConfiguration(providerCode) {
    const fields = PROVIDER_FIELDS[providerCode];
    if (!fields) throw new Error("Unsupported provider configuration");

    const pool = await getDatabase();
    const result = await pool.request()
        .input("ProviderCode", sql.NVarChar(20), providerCode)
        .query(`
            SELECT Configuration, IsConfigured FROM dbo.AuthenticationProviders
            WHERE ProviderCode = @ProviderCode
        `);
    const provider = result.recordset[0];
    if (!provider) throw new Error("Authentication provider not found");

    const stored = provider.Configuration ? JSON.parse(provider.Configuration) : {};
    const configuration = {};
    for (const field of fields.normal) configuration[field] = stored[field] ?? "";
    for (const field of fields.secret) {
        configuration[`${field}_SET`] =
            typeof stored[field] === "string" && stored[field].startsWith("v1:");
    }
    return { providerCode, isConfigured: provider.IsConfigured, configuration };
}

export async function saveProviderConfiguration(providerCode, updates) {
    const fields = PROVIDER_FIELDS[providerCode];
    if (!fields) throw new Error("Unsupported provider configuration");
    if (!updates || typeof updates !== "object" || Array.isArray(updates)) {
        throw new Error("Invalid provider configuration");
    }
    const allowedFields = [...fields.normal, ...fields.secret];
    for (const [field, value] of Object.entries(updates)) {
        if (!allowedFields.includes(field)) throw new Error(`Unsupported configuration field: ${field}`);
        if (typeof value !== "string") throw new Error(`Invalid value for ${field}`);
        if (value.length > 2048) throw new Error(`Value too long for ${field}`);
    }

    const pool = await getDatabase();
    const transaction = new sql.Transaction(pool);
    await transaction.begin();
    try {
        const result = await new sql.Request(transaction)
            .input("ProviderCode", sql.NVarChar(20), providerCode)
            .query(`
                SELECT Configuration FROM dbo.AuthenticationProviders WITH (UPDLOCK, HOLDLOCK)
                WHERE ProviderCode = @ProviderCode
            `);
        if (!result.recordset.length) throw new Error("Authentication provider not found");
        if (result.recordset[0].IsEnabled) {
            throw new Error("Disable and deselect the provider before editing its configuration");
        }
        const configuration = result.recordset[0].Configuration
            ? JSON.parse(result.recordset[0].Configuration) : {};

        for (const field of fields.normal) {
            if (Object.hasOwn(updates, field)) configuration[field] = updates[field].trim();
        }
        for (const field of fields.secret) {
            if (Object.hasOwn(updates, field) && updates[field].length > 0) {
                configuration[field] = encryptSecret(updates[field]);
            }
        }

        await new sql.Request(transaction)
            .input("ProviderCode", sql.NVarChar(20), providerCode)
            .input("Configuration", sql.NVarChar(sql.MAX), JSON.stringify(configuration))
            .query(`
                UPDATE dbo.AuthenticationProviders SET
                    Configuration = @Configuration,
                    IsConfigured = 0,
                    UpdatedAt = SYSDATETIME()
                WHERE ProviderCode = @ProviderCode
            `);
        await transaction.commit();
        return { updated: true, providerCode, requiresValidation: true };
    } catch (error) {
        await transaction.rollback().catch(() => {});
        throw error;
    }
}

// Internal use only: decrypted values must never be returned by an API route.
export async function getProviderConfigurationForValidation(providerCode) {
    const fields = PROVIDER_FIELDS[providerCode];
    if (!fields) throw new Error("Unsupported authentication provider");
    const pool = await getDatabase();
    const result = await pool.request()
        .input("ProviderCode", sql.NVarChar(20), providerCode)
        .query(`
            SELECT Configuration FROM dbo.AuthenticationProviders
            WHERE ProviderCode = @ProviderCode
        `);
    if (!result.recordset.length) throw new Error("Authentication provider not found");
    const stored = result.recordset[0].Configuration
        ? JSON.parse(result.recordset[0].Configuration) : {};
    const configuration = {};
    for (const field of fields.normal) configuration[field] = stored[field] ?? "";
    for (const field of fields.secret) {
        configuration[field] = stored[field] ? decryptSecret(stored[field]) : "";
    }
    return configuration;
}

// Internal use only: includes PasswordHash.
export async function getLocalAdministrator() {
    const pool = await getDatabase();
    const result = await pool.request().query(`
        SELECT Id, Username, PasswordHash FROM dbo.LocalAdministrator WHERE Id = 1
    `);
    return result.recordset[0] ?? null;
}

export async function getLocalAdministratorStatus() {
    const pool = await getDatabase();
    const result = await pool.request().query(`
        SELECT CASE WHEN EXISTS (
            SELECT 1 FROM dbo.LocalAdministrator WHERE Id = 1
        ) THEN 1 ELSE 0 END AS IsConfigured
    `);
    return { isConfigured: Boolean(result.recordset[0].IsConfigured) };
}

export async function initializeLocalAdministrator(username, passwordHash) {
    if (typeof username !== "string" || !username.trim() || username.trim().length > 100) {
        throw new Error("Invalid administrator username");
    }
    if (typeof passwordHash !== "string" || !passwordHash.startsWith("scrypt-v1:") || passwordHash.length > 255) {
        throw new Error("Invalid administrator password hash");
    }
    const pool = await getDatabase();
    const transaction = new sql.Transaction(pool);
    await transaction.begin();
    try {
        await new sql.Request(transaction)
            .input("Username", sql.NVarChar(100), username.trim())
            .input("PasswordHash", sql.NVarChar(255), passwordHash)
            .query(`
                IF EXISTS (SELECT 1 FROM dbo.LocalAdministrator WITH (UPDLOCK, HOLDLOCK) WHERE Id = 1)
                BEGIN
                    THROW 50001, 'Local Administrator already exists', 1;
                END;

                INSERT INTO dbo.LocalAdministrator (Id, Username, PasswordHash)
                VALUES (1, @Username, @PasswordHash);

                UPDATE dbo.AuthenticationProviders SET
                    IsConfigured = 1,
                    UpdatedAt = SYSDATETIME()
                WHERE ProviderCode = 'LOCAL';
            `);
        await transaction.commit();
        return { success: true, username: username.trim() };
    } catch (error) {
        await transaction.rollback().catch(() => {});
        throw error;
    }
}


// Enable only tested providers. Policy changes are transactional so that a
// disabled or unconfigured provider can never become the selected primary.
export async function setAuthenticationProviderEnabled(code, enabled) {
    if (!["LOCAL", "AD", "ADFS"].includes(code) || typeof enabled !== "boolean") {
        throw new Error("Invalid authentication provider or state");
    }

    const pool = await getDatabase();
    const tx = new sql.Transaction(pool);
    await tx.begin();
    try {
        // Keep provider state and the selected login method consistent in one transaction.
        const rows = await new sql.Request(tx).query(`
            SELECT Id, ProviderCode, IsEnabled, IsConfigured
            FROM dbo.AuthenticationProviders WITH (UPDLOCK, HOLDLOCK)
            ORDER BY Id
        `);
        const byCode = Object.fromEntries(rows.recordset.map(row => [row.ProviderCode, row]));
        const target = byCode[code];
        if (!target) throw new Error("Provider not found");
        if (enabled && !target.IsConfigured) {
            throw new Error("Configure and test the provider before enabling it");
        }

        const updated = {
            ...byCode,
            [code]: { ...target, IsEnabled: enabled }
        };
        const available = name => Boolean(updated[name]?.IsEnabled && updated[name]?.IsConfigured);

        const primaryCode = available("ADFS") ? "ADFS"
            : available("AD") ? "AD"
            : available("LOCAL") ? "LOCAL" : null;
        if (!primaryCode) throw new Error("At least one usable authentication provider must remain enabled");

        const policyResult = await new sql.Request(tx).query(`
            SELECT FailoverEnabled FROM dbo.AuthenticationPolicy WITH (UPDLOCK, HOLDLOCK) WHERE Id=1
        `);
        if (!policyResult.recordset.length) throw new Error("Authentication policy missing");

        const failoverEnabled = Boolean(policyResult.recordset[0].FailoverEnabled);
        if (failoverEnabled && available("ADFS") && !available("AD")) {
            throw new Error("Disable AD FS failover before disabling the Active Directory login provider");
        }

        const failover = failoverEnabled && primaryCode === "ADFS" && available("AD");

        await new sql.Request(tx)
            .input("Code", sql.NVarChar(20), code)
            .input("Enabled", sql.Bit, enabled)
            .query(`UPDATE dbo.AuthenticationProviders SET IsEnabled=@Enabled,
                UpdatedAt=SYSDATETIME() WHERE ProviderCode=@Code`);

        await new sql.Request(tx)
            .input("PrimaryId", sql.Int, updated[primaryCode].Id)
            .input("SecondaryId", sql.Int, failover ? updated.AD.Id : null)
            .input("Failover", sql.Bit, failover)
            .query(`UPDATE dbo.AuthenticationPolicy SET PrimaryProviderId=@PrimaryId,
                SecondaryProviderId=@SecondaryId, FailoverEnabled=@Failover,
                UpdatedAt=SYSDATETIME() WHERE Id=1`);

        await tx.commit();
        return { providerCode: code, enabled, primaryProvider: primaryCode, failoverEnabled: failover };
    } catch (error) {
        await tx.rollback().catch(() => {});
        throw error;
    }
}

export async function markProviderVerified(code) {
    if (!["AD", "ADFS"].includes(code)) throw new Error("Unsupported provider");
    const pool = await getDatabase();
    // Caller must perform a successful test of the STORED configuration first.
    await pool.request().input("Code", sql.NVarChar(20), code).query(`
        UPDATE dbo.AuthenticationProviders
        SET IsConfigured=1,UpdatedAt=SYSDATETIME()
        WHERE ProviderCode=@Code AND Configuration IS NOT NULL`);
}

export async function saveAuthenticationPolicy(primaryCode, secondaryCode, failoverEnabled) {
    if (!["LOCAL", "AD", "ADFS"].includes(primaryCode) ||
        (secondaryCode !== null && !["AD", "ADFS"].includes(secondaryCode)) ||
        typeof failoverEnabled !== "boolean" ||
        (failoverEnabled && !(primaryCode === "ADFS" && secondaryCode === "AD")) ||
        (secondaryCode && secondaryCode === primaryCode)) {
        throw new Error("Invalid policy. Automatic failover supports AD FS primary to AD secondary only");
    }
    if (failoverEnabled && !secondaryCode) throw new Error("Select AD as secondary");
    const pool = await getDatabase(); const tx = new sql.Transaction(pool);
    await tx.begin();
    try {
        const rows = await new sql.Request(tx).query(`
            SELECT Id,ProviderCode,IsEnabled,IsConfigured FROM dbo.AuthenticationProviders WITH (UPDLOCK,HOLDLOCK)`);
        const byCode = Object.fromEntries(rows.recordset.map(x=>[x.ProviderCode,x]));
        const primary=byCode[primaryCode], secondary=secondaryCode?byCode[secondaryCode]:null;
        // AD FS sign-in still resolves employee profile and groups from AD.
        // Require that directory connection to have passed validation as well.
        if (primaryCode === "ADFS" && !byCode.AD?.IsConfigured) {
            throw new Error("Verify the saved Active Directory connection before selecting AD FS");
        }
        if (!primary?.IsEnabled || !primary?.IsConfigured) throw new Error("Primary provider must be enabled and verified");
        if (failoverEnabled && (!secondary?.IsEnabled || !secondary?.IsConfigured)) {
            throw new Error("Secondary provider must be enabled and verified");
        }
        await new sql.Request(tx).input('Primary',sql.Int,primary.Id)
            .input('Secondary',sql.Int,secondary?.Id??null)
            .input('Failover',sql.Bit,failoverEnabled)
            .query(`UPDATE dbo.AuthenticationPolicy SET PrimaryProviderId=@Primary,
                SecondaryProviderId=@Secondary,FailoverEnabled=@Failover,
                UpdatedAt=SYSDATETIME() WHERE Id=1`);
        await tx.commit(); return getAuthenticationPolicy();
    }catch(e){await tx.rollback().catch(()=>{});throw e;}
}

// Update the only administrator password if it has not changed since verification.
export async function updateLocalAdministratorPassword(previousHash, newHash) {
    const pool = await getDatabase();
    const result = await pool.request()
        .input("PreviousHash", sql.NVarChar(255), previousHash)
        .input("NewHash", sql.NVarChar(255), newHash)
        .query(`UPDATE dbo.LocalAdministrator
                SET PasswordHash = @NewHash, UpdatedAt = SYSDATETIME()
                WHERE Id = 1 AND PasswordHash = @PreviousHash`);
    return result.rowsAffected[0] === 1;
}
