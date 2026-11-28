export function maskAddress(value) {
    if (value == null) return value;
    if (typeof value !== 'string') return value;

    const trimmed = value.trim();
    if (!trimmed) return trimmed;
    if (trimmed.length <= 12) return '***';

    return `${trimmed.slice(0, 6)}...${trimmed.slice(-4)}`;
}

const ADDRESS_PATTERNS = [
    /\b0x[a-fA-F0-9]{40}\b/g,
    /\bT[1-9A-HJ-NP-Za-km-z]{33}\b/g,
    /\bbc1[a-z0-9]{25,87}\b/gi,
    /\btb1[a-z0-9]{25,87}\b/gi,
    /\bbitcoincash:[qp][a-z0-9]{10,}\b/gi,
    /\b[qp][a-z0-9]{38,}\b/gi,
    /\b[13][a-km-zA-HJ-NP-Z1-9]{25,34}\b/g,
    /\br[1-9A-HJ-NP-Za-km-z]{24,34}\b/g,
    /\b0:[a-fA-F0-9]{64}\b/g,
    /\bUQ[A-Za-z0-9_-]{46,}\b/g,
    /\baddr1[a-z0-9]{50,}\b/gi,
];

export function redactAddressesInString(text) {
    if (typeof text !== 'string' || !text) return text;

    let result = text;
    for (const pattern of ADDRESS_PATTERNS) {
        result = result.replace(pattern, (match) => maskAddress(match));
    }
    return result;
}

function redactValue(value, depth = 0) {
    if (depth > 6 || value == null) return value;

    if (value instanceof Error) {
        const detail = value.message || value.code || String(value);
        return redactAddressesInString(detail);
    }

    if (typeof value === 'string') {
        return redactAddressesInString(value);
    }

    if (Array.isArray(value)) {
        return value.map((item) => redactValue(item, depth + 1));
    }

    if (typeof value === 'object') {
        const redacted = {};
        for (const [key, nested] of Object.entries(value)) {
            redacted[key] = redactValue(nested, depth + 1);
        }
        return redacted;
    }

    return value;
}

export function redactLogArgs(args) {
    return args.map((arg) => redactValue(arg));
}

export function shouldRedactLogs() {
    if (process.env.REDACT_LOG_ADDRESSES === 'false') {
        return false;
    }

    if (process.env.REDACT_LOG_ADDRESSES === 'true') {
        return true;
    }

    return Boolean(process.env.ADDRESS_ENCRYPTION_KEY);
}

export function installLogRedaction() {
    if (!shouldRedactLogs() || console.__addressRedactionInstalled) {
        return;
    }

    for (const method of ['log', 'info', 'warn', 'error']) {
        const original = console[method].bind(console);
        console[method] = (...args) => original(...redactLogArgs(args));
    }

    console.__addressRedactionInstalled = true;
}
