import fs from "node:fs";
import { Client } from "ldapts";
import * as oidc from "openid-client";

const AD_CA_PATH =
    "/home/admin/InternalWeb/MAETS-Internal-Website/Backend/certs/MAETS-AD19-ROOT-CA.cer";

export async function validateAD(configuration) {
    const {
        LDAP_URL,
        LDAP_BASE_DN,
        LDAP_BIND_DN,
        LDAP_BIND_PASSWORD
    } = configuration;

    if (!LDAP_URL || !LDAP_BASE_DN || !LDAP_BIND_DN || !LDAP_BIND_PASSWORD) {
        throw new Error("Active Directory configuration is incomplete");
    }

    const url = new URL(LDAP_URL);
    if (url.protocol !== "ldaps:" || url.username || url.password) {
        throw new Error("Active Directory must use an LDAPS URL without embedded credentials");
    }

    const client = new Client({
        url: LDAP_URL,
        tlsOptions: {
            ca: [fs.readFileSync(AD_CA_PATH)],
            rejectUnauthorized: true
        },
        timeout: 5000,
        connectTimeout: 10000
    });

    try {
        await client.bind(LDAP_BIND_DN, LDAP_BIND_PASSWORD);
        const { searchEntries } = await client.search(LDAP_BASE_DN, {
            scope: "base",
            filter: "(objectClass=*)",
            attributes: ["distinguishedName"],
            sizeLimit: 1
        });
        if (searchEntries.length === 0) {
            throw new Error("LDAP search base could not be verified");
        }
        return {
            valid: true,
            provider: "AD",
            message: "LDAPS connection, bind and search successful"
        };
    } finally {
        await client.unbind().catch(() => {});
    }
}

export async function validateADFS(configuration) {
    const {
        ADFS_ISSUER,
        ADFS_CLIENT_ID,
        ADFS_CLIENT_SECRET,
        ADFS_REDIRECT_URI
    } = configuration;

    if (!ADFS_ISSUER || !ADFS_CLIENT_ID || !ADFS_CLIENT_SECRET || !ADFS_REDIRECT_URI) {
        throw new Error("AD FS configuration is incomplete");
    }

    const issuer = new URL(ADFS_ISSUER);
    const redirect = new URL(ADFS_REDIRECT_URI);

    // Restrict server-side discovery to the MAETS HTTPS domain.
    // A dedicated explicit hostname allowlist is preferable before production rollout.
    const hostname = issuer.hostname.toLowerCase();
    if (
        issuer.protocol !== "https:" ||
        (hostname !== "maets.net" && !hostname.endsWith(".maets.net")) ||
        (issuer.port && issuer.port !== "443") ||
        issuer.username || issuer.password || issuer.search || issuer.hash
    ) {
        throw new Error("AD FS issuer must use an approved MAETS HTTPS hostname");
    }

    if (
        redirect.protocol !== "https:" ||
        redirect.origin !== "https://intweb.maets.net" ||
        redirect.username || redirect.password
    ) {
        throw new Error("Invalid AD FS redirect URI");
    }

    const config = await oidc.discovery(
        issuer,
        ADFS_CLIENT_ID,
        ADFS_CLIENT_SECRET,
        undefined,
        { timeout: 10 }
    );
    const metadata = config.serverMetadata();
    if (
        !metadata.authorization_endpoint ||
        !metadata.token_endpoint ||
        !metadata.jwks_uri ||
        metadata.issuer !== ADFS_ISSUER
    ) {
        throw new Error("AD FS discovery returned invalid or incomplete metadata");
    }

    return {
        valid: true,
        provider: "ADFS",
        message: "AD FS OIDC discovery successful (client credentials and MFA not yet verified)",
        issuer: metadata.issuer
    };
}
