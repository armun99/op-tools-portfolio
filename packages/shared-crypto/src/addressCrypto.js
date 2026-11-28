import crypto from 'crypto';
import {
    getDecryptionSecrets,
    getPrimaryEncryptionSecret,
} from './encryptionKeys.js';

const ALGORITHM = 'aes-256-gcm';
const PREFIX = 'enc:v1:';
const IV_CONTEXT = 'monitoring-addresses:v1';

const EVM_NETWORKS = new Set([
    'ETH', 'BSC', 'POL', 'MATIC', 'ARB', 'OP', 'FTM', 'BASE', 'AVAX', 'BNB', 'SONIC', 'KCC',
]);

function deriveKey(secret) {
    return crypto.createHash('sha256').update(secret).digest();
}

export function isEncryptedAddress(value) {
    return typeof value === 'string' && value.startsWith(PREFIX);
}

export function normalizeAddressForEncryption(address, context = '') {
    const trimmed = address.trim();
    if (!trimmed) return trimmed;

    if (context && EVM_NETWORKS.has(context.toUpperCase())) {
        return trimmed.toLowerCase();
    }

    if (context === 'addressbook') {
        return trimmed.toLowerCase();
    }

    return trimmed;
}

function deriveIv(normalizedAddress, context) {
    return crypto
        .createHash('sha256')
        .update(`${IV_CONTEXT}|${context}|${normalizedAddress}`)
        .digest()
        .subarray(0, 12);
}

function decryptWithSecret(secret, value) {
    const key = deriveKey(secret);
    const payload = Buffer.from(value.slice(PREFIX.length), 'base64');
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

export function encryptAddress(address, context = '') {
    if (!address) return address;
    if (isEncryptedAddress(address)) return address;

    const normalized = normalizeAddressForEncryption(address, context);
    const key = deriveKey(getPrimaryEncryptionSecret());
    const iv = deriveIv(normalized, context);
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    const encrypted = Buffer.concat([
        cipher.update(address.trim(), 'utf8'),
        cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();

    return PREFIX + Buffer.concat([iv, authTag, encrypted]).toString('base64');
}

export function decryptAddress(value) {
    if (!value) return value;
    if (!isEncryptedAddress(value)) return value;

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
