import fs from "node:fs";
import { Client } from "ldapts";
import { getProviderConfigurationForValidation } from "../Database/Queries/Authentication.js";
import { getEnabledPermissionGroupMappings } from "../Database/Queries/Permissions.js";

const CA = new URL("../certs/MAETS-AD19-ROOT-CA.cer", import.meta.url);

function sidFromLDAP(value) {
    if (typeof value === "string" && /^S-1-\d+(?:-\d+)+$/.test(value)) return value;
    const bytes = Buffer.isBuffer(value) ? value :
        value instanceof Uint8Array ? Buffer.from(value) : null;
    if (!bytes || bytes.length < 8 || bytes[0] !== 1) return null;
    const count = bytes[1];
    if (count > 15 || bytes.length !== 8 + count * 4) return null;
    let authority = 0;
    for (let i = 2; i < 8; i++) authority = authority * 256 + bytes[i];
    let sid = `S-1-${authority}`;
    for (let i = 0; i < count; i++) sid += `-${bytes.readUInt32LE(8 + i * 4)}`;
    return sid;
}

function valuesOf(value) {
    return value == null ? [] : Array.isArray(value) ? value : [value];
}

/**
 * Resolve permissions from trusted Active Directory group SIDs and database mappings.
 * Prefer tokenGroups for nested/primary-group membership. Because some directory
 * servers omit the computed attribute, also resolve direct memberOf group DNs
 * back to group objects and verify their objectSid. Never trust a group name
 * sent by the browser or grant based on a DN/name alone.
 */
export async function resolvePermissions(user) {
    if (user.authProvider === "LOCAL") return [];
    if (!["AD", "ADFS"].includes(user.authProvider)) throw new Error("Unknown authentication provider");
    if (typeof user.dn !== "string" || !user.dn) throw new Error("Authenticated user DN is missing");

    const mappings = await getEnabledPermissionGroupMappings();
    if (!mappings.length) return [];

    const config = await getProviderConfigurationForValidation("AD");
    if (!["LDAP_URL", "LDAP_BIND_DN", "LDAP_BIND_PASSWORD"].every(k => config[k])) {
        throw new Error("AD directory configuration required to resolve permissions");
    }
    if (new URL(config.LDAP_URL).protocol !== "ldaps:") {
        throw new Error("LDAPS is required to resolve permissions");
    }

    const client = new Client({
        url: config.LDAP_URL,
        tlsOptions: { ca: [fs.readFileSync(CA)], rejectUnauthorized: true },
        timeout: 5000,
        connectTimeout: 10000
    });
    try {
        await client.bind(config.LDAP_BIND_DN, config.LDAP_BIND_PASSWORD);
        const { searchEntries } = await client.search(user.dn, {
            scope: "base",
            filter: "(objectClass=user)",
            attributes: ["tokenGroups", "memberOf"],
            sizeLimit: 1
        });
        if (searchEntries.length !== 1) {
            throw new Error("Authenticated user not found during permission resolution");
        }
        const entry = searchEntries[0];
        const sids = new Set(valuesOf(entry.tokenGroups).map(sidFromLDAP).filter(Boolean));

        // Fallback for missing/unreadable tokenGroups and direct memberships.
        // A DN is only used to locate AD's actual group object; authorization
        // still matches the returned object's binary SID to the stored SID.
        const groupDNs = [...new Set(valuesOf(entry.memberOf).filter(v => typeof v === "string" && v))];
        for (const groupDN of groupDNs) {
            const { searchEntries: groups } = await client.search(groupDN, {
                scope: "base",
                filter: "(objectClass=group)",
                attributes: ["objectSid"],
                sizeLimit: 1
            });
            if (groups.length === 1) {
                const sid = sidFromLDAP(groups[0].objectSid);
                if (sid) sids.add(sid);
            }
        }

        if (!sids.size) {
            throw new Error("AD returned no usable security-group SIDs for the authenticated user");
        }
        const permissions = [...new Set(mappings
            .filter(mapping => sids.has(mapping.ADGroupSID))
            .map(mapping => mapping.PermissionKey))].sort();
        console.info(`Permissions resolved for ${user.username}: ${permissions.length} mapped permission(s)`);
        return permissions;
    } finally {
        await client.unbind().catch(() => {});
    }
}
