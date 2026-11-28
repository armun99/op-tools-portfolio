/**
 * Free Litecoin Esplora (litecoinspace.org by default).
 */
import { createEsploraClient } from './esploraUtxoClient.js';

const ltc = createEsploraClient({
    base: process.env.LTC_ESPLORA_BASE || 'https://litecoinspace.org/api',
    delayMs: Math.max(0, parseInt(process.env.LTC_ESPLORA_DELAY_MS || '80', 10) || 80),
    unit: 'LTC',
    label: 'Esplora-LTC',
});

export function getLtcEsploraBase() {
    return ltc.getBase();
}

export async function fetchLtcEsploraTipHeight() {
    return ltc.fetchTipHeight();
}

export async function fetchLtcEsploraBlockTransactions(height) {
    return ltc.fetchBlockTransactions(height);
}
