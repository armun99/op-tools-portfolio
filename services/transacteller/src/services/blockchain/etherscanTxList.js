/**
 * Normalize Etherscan/Routescan v2 account txlist/tokentx style responses.
 * Empty accounts succeed. NOTOK / rate-limit / invalid-key throw so monitor-health records failure.
 *
 * @param {any} responseData - axios response.data
 * @param {{ label?: string }} [options]
 * @returns {any[]}
 */
export function getEtherscanTxList(responseData, { label = 'Etherscan' } = {}) {
    const status = responseData?.status;
    const message = String(responseData?.message || '');
    const result = responseData?.result;

    if (Array.isArray(result)) {
        return result;
    }

    const resultText = typeof result === 'string' ? result : '';
    const haystack = `${message} ${resultText}`.toLowerCase();

    // Genuine empty history — treat as healthy poll
    if (
        haystack.includes('no transactions found') ||
        haystack.includes('no records found') ||
        haystack.includes('no token transfers found')
    ) {
        return [];
    }

    const detail = resultText || message || (responseData ? 'unexpected response' : 'empty response');
    throw new Error(`[${label}] API error: ${detail}`);
}
