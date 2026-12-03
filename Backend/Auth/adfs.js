import * as oidc from "openid-client";
import { createHash } from "node:crypto";
import { getProviderConfigurationForValidation } from "../Database/Queries/Authentication.js";

const SITE = "https://intweb.maets.net";
let cache;
let cacheKey;

export async function getADFSSettings() {
    const settings = await getProviderConfigurationForValidation("ADFS");
    for (const key of ["ADFS_ISSUER","ADFS_CLIENT_ID","ADFS_CLIENT_SECRET","ADFS_REDIRECT_URI"]) {
        if (!settings[key]) throw new Error(`AD FS setting ${key} is missing`);
    }
    if (new URL(settings.ADFS_ISSUER).protocol !== "https:" ||
        settings.ADFS_REDIRECT_URI !== `${SITE}/auth/callback`) {
        throw new Error("Untrusted AD FS URL or redirect URI");
    }
    return settings;
}
export async function getADFSClient() {
    const settings = await getADFSSettings();
    const key = createHash("sha256").update(JSON.stringify([
        settings.ADFS_ISSUER,settings.ADFS_CLIENT_ID,settings.ADFS_CLIENT_SECRET
    ])).digest("hex");
    if (!cache || cacheKey !== key) {
        cache = await oidc.discovery(new URL(settings.ADFS_ISSUER),
            settings.ADFS_CLIENT_ID,settings.ADFS_CLIENT_SECRET);
        cacheKey = key;
    }
    return { config:cache, settings, fingerprint:key };
}
export function generateAuthState(){return {
    state:oidc.randomState(), nonce:oidc.randomNonce(),
    codeVerifier:oidc.randomPKCECodeVerifier()
};}
export function generateCodeChallenge(verifier){return oidc.calculatePKCECodeChallenge(verifier);}
