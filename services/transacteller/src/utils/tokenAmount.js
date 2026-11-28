/**
 * Convert on-chain token amounts (wei/base units) to a human-readable decimal string.
 * Uses BigInt so values like 42 USDT (18 decimals) are not corrupted by JS Number precision.
 */
export function formatTokenAmount(rawValue, decimals, fractionDigits = 6, defaultDecimals = 18) {
    let dec = Number(decimals);
    if (!Number.isFinite(dec) || dec <= 0) {
        dec = defaultDecimals;
    }

    try {
        const raw = BigInt(String(rawValue ?? '0').split('.')[0]);
        if (dec === 0) {
            return raw.toString();
        }

        const base = 10n ** BigInt(dec);
        const whole = raw / base;
        const fraction = raw % base;

        if (fraction === 0n) {
            return trimFraction(whole.toString(), fractionDigits);
        }

        const fracStr = fraction
            .toString()
            .padStart(dec, '0')
            .slice(0, fractionDigits)
            .replace(/0+$/, '');

        const combined = fracStr ? `${whole}.${fracStr}` : whole.toString();
        return trimFraction(combined, fractionDigits);
    } catch {
        return String(rawValue ?? '0');
    }
}

function trimFraction(value, fractionDigits) {
    if (!value.includes('.')) {
        return value;
    }

    const [whole, frac = ''] = value.split('.');
    const trimmed = frac.slice(0, fractionDigits).replace(/0+$/, '');
    return trimmed ? `${whole}.${trimmed}` : whole;
}

export function formatGasFeeInNative(gasPrice, gasUsed, nativeDecimals = 18) {
    try {
        const feeWei = BigInt(String(gasPrice ?? '0')) * BigInt(String(gasUsed ?? '0'));
        return formatTokenAmount(feeWei.toString(), nativeDecimals, 8);
    } catch {
        return '0';
    }
}
