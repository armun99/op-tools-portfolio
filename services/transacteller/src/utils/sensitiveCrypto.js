import crypto from 'crypto';
import {
    getDecryptionSecrets,
    getPrimaryEncryptionSecret,
} from './encryptionKeys.js';

export const ENCRYPTION_PREFIX = 'enc:v1:';
const ALGORITHM = 'aes-256-gcm';
const IV_CONTEXT = 'monitoring-sensitive:v1';

export function isEncrypted(value) {
    return typeof value === 'string' && value.startsWith(ENCRYPTION_PREFIX);
}

export function isEncryptionConfigured() {
    return Boolean(process.env.ADDRESS_ENCRYPTION_KEY);
}

function deriveKey(secret) {
    return crypto.createHash('sha256').update(secret).digest();
}

function deriveIv(normalizedValue, domain) {
    return crypto
        .createHash('sha256')
        .update(`${IV_CONTEXT}|${domain}|${normalizedValue}`)
        .digest()
        .subarray(0, 12);
}

function decryptWithSecret(secret, value) {
    const key = deriveKey(secret);
    const payload = Buffer.from(value.slice(ENCRYPTION_PREFIX.length), 'base64');
    const iv = payload.subarray(0, 12);
    const authTag = payload.subarray(12, 28);
    const encrypted = payload.subarray(28);
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);

    return Buffer.concat([
        decipher.update(encrypted),
        decipher.final(),
    ]).toString('utf8');
}

/** New writes always use ADDRESS_ENCRYPTION_KEY from .env */
export function encryptSensitive(plaintext, domain, normalize = (v) => v) {
    if (plaintext == null || plaintext === '') {
        return plaintext;
    }

    if (isEncrypted(plaintext)) {
        return plaintext;
    }

    if (!isEncryptionConfigured()) {
        return plaintext;
    }

    const trimmed = String(plaintext).trim();
    const normalized = normalize(trimmed);
    const key = deriveKey(getPrimaryEncryptionSecret());
    const iv = deriveIv(normalized, domain);
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    const encrypted = Buffer.concat([
        cipher.update(trimmed, 'utf8'),
        cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();

    return ENCRYPTION_PREFIX + Buffer.concat([iv, authTag, encrypted]).toString('base64');
}

/** Reads try .env key first, then ADDRESS_ENCRYPTION_KEY_LEGACY for older rows */
export function decryptSensitive(value) {
    if (value == null || value === '') {
        return value;
    }

    if (!isEncrypted(value)) {
        return value;
    }

    const secrets = getDecryptionSecrets();
    let lastError;

    for (const secret of secrets) {
        try {
            return decryptWithSecret(secret, value);
        } catch (err) {
            lastError = err;
        }
    }

    throw lastError;
}
