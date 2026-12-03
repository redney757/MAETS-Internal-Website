
import {
    randomBytes,
    scrypt as scryptCallback,
    timingSafeEqual
} from "node:crypto";

import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);

const KEY_LENGTH = 64;
const SALT_LENGTH = 32;
const PASSWORD_VERSION = "scrypt-v1";

const SCRYPT_OPTIONS = {
    N: 16384,
    r: 8,
    p: 1,
    maxmem: 32 * 1024 * 1024
};

export async function hashLocalAdminPassword(password) {
    if (
        typeof password !== "string" ||
        password.length < 12 ||
        Buffer.byteLength(password, "utf8") > 1024
    ) {
        throw new Error(
            "Administrator password must be at least 12 characters and no more than 1024 bytes"
        );
    }

    const salt = randomBytes(SALT_LENGTH);

    const derivedKey = await scrypt(
        password,
        salt,
        KEY_LENGTH,
        SCRYPT_OPTIONS
    );

    return [
        PASSWORD_VERSION,
        salt.toString("base64"),
        derivedKey.toString("base64")
    ].join(":");
}

export async function verifyLocalAdminPassword(password, storedHash) {
    if (
        typeof password !== "string" ||
        Buffer.byteLength(password, "utf8") > 1024 ||
        typeof storedHash !== "string"
    ) {
        return false;
    }

    const parts = storedHash.split(":");

    if (
        parts.length !== 3 ||
        parts[0] !== PASSWORD_VERSION
    ) {
        return false;
    }

    try {
        const salt = Buffer.from(parts[1], "base64");
        const expectedHash = Buffer.from(parts[2], "base64");

        if (
            salt.length !== SALT_LENGTH ||
            expectedHash.length !== KEY_LENGTH
        ) {
            return false;
        }

        const actualHash = await scrypt(
            password,
            salt,
            KEY_LENGTH,
            SCRYPT_OPTIONS
        );

        return timingSafeEqual(actualHash, expectedHash);
    } catch {
        return false;
    }
}
