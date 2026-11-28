export function getPrimaryEncryptionSecret() {
    const secret = process.env.ADDRESS_ENCRYPTION_KEY;
    if (!secret) {
        throw new Error('ADDRESS_ENCRYPTION_KEY is not set in environment variables');
    }
    return secret;
}

export function getLegacyEncryptionSecret() {
    return process.env.ADDRESS_ENCRYPTION_KEY_LEGACY || null;
}

/** Primary first, then optional legacy — used only for decrypt. */
export function getDecryptionSecrets() {
    const primary = getPrimaryEncryptionSecret();
    const legacy = getLegacyEncryptionSecret();
    if (legacy && legacy !== primary) {
        return [primary, legacy];
    }
    return [primary];
}
