
import crypto from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const VERSION = "v1";

function getEncryptionKey() {
    const encoded = process.env.INT_WEB_V2_ENCRYPTION_KEY;

    if (!encoded) {
        throw new Error("INT_WEB_V2_ENCRYPTION_KEY is not configured");
    }

    const key = Buffer.from(encoded, "base64");

    if (
        key.length !== 32 ||
        key.toString("base64") !== encoded
    ) {
        throw new Error("Invalid encryption key");
    }

    return key;
}

export function encryptSecret(value) {
    if (typeof value !== "string") {
        throw new TypeError("Secret must be a string");
    }

    const iv = crypto.randomBytes(IV_LENGTH);

    const cipher = crypto.createCipheriv(
        ALGORITHM,
        getEncryptionKey(),
        iv
    );

    const encrypted = Buffer.concat([
        cipher.update(value, "utf8"),
        cipher.final()
    ]);

    const tag = cipher.getAuthTag();

    return [
        VERSION,
        iv.toString("base64"),
        tag.toString("base64"),
        encrypted.toString("base64")
    ].join(":");
}

export function decryptSecret(value) {
    if (typeof value !== "string") {
        throw new TypeError("Encrypted secret must be a string");
    }

    const parts = value.split(":");

    if (parts.length !== 4 || parts[0] !== VERSION) {
        throw new Error("Unsupported encrypted secret format");
    }

    const [, ivEncoded, tagEncoded, dataEncoded] = parts;

    const iv = Buffer.from(ivEncoded, "base64");
    const tag = Buffer.from(tagEncoded, "base64");
    const encrypted = Buffer.from(dataEncoded, "base64");

    if (iv.length !== IV_LENGTH || tag.length !== TAG_LENGTH) {
        throw new Error("Invalid encrypted secret");
    }

    const decipher = crypto.createDecipheriv(
        ALGORITHM,
        getEncryptionKey(),
        iv
    );

    decipher.setAuthTag(tag);

    return Buffer.concat([
        decipher.update(encrypted),
        decipher.final()
    ]).toString("utf8");
}
