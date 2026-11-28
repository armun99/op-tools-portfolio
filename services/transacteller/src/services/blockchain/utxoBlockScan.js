/**
 * CryptoAPIs UTXO block data helpers.
 * Product: Blocks UTXO (not Address Latest).
 *
 * Endpoints:
 *   GET /blocks/utxo/{blockchain}/mainnet/latest
 *   GET /blocks/utxo/{blockchain}/mainnet/height/{height}/transactions
 */
import { cryptoApiClient } from './cryptoApiClient.js';

const PAGE_LIMIT = Math.min(
    100,
    Math.max(10, parseInt(process.env.CRYPTOAPIS_BLOCK_TX_PAGE || '50', 10) || 50),
);
const PAGE_DELAY_MS = Math.max(0, parseInt(process.env.CRYPTOAPIS_BLOCK_PAGE_DELAY_MS || '150', 10) || 150);

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

function assertOk(response, label) {
    if (typeof response.data === 'string' && response.data.includes('<!DOCTYPE html>')) {
        throw new Error(`CryptoAPIs ${label}: HTML error page (${response.status})`);
    }
    if (response.data?.error) {
        const code = response.data.error.code || 'unknown';
        const message = response.data.error.message || 'error';
        throw new Error(`CryptoAPIs ${label}: ${code} — ${message}`);
    }
    if (response.status !== 200 || !response.data?.data) {
        throw new Error(`CryptoAPIs ${label}: HTTP ${response.status}`);
    }
    return response.data.data;
}

/**
 * @param {'bitcoin'|'litecoin'|'dogecoin'|'bitcoin-cash'|'dash'} blockchain
 * @returns {Promise<number>} tip height
 */
export async function fetchUtxoTipHeight(blockchain) {
    const response = await cryptoApiClient.get(`/blocks/utxo/${blockchain}/mainnet/latest`, {
        params: { limit: 1 },
        validateStatus: (s) => s < 500,
        timeout: 45000,
    });
    const data = assertOk(response, `${blockchain} tip`);
    const tip = data.items?.[0]?.height;
    if (!Number.isFinite(tip)) {
        throw new Error(`CryptoAPIs ${blockchain}: could not read tip height`);
    }
    return tip;
}

/**
 * Map CryptoAPIs block-tx shape → address-latest-like shape
 * ({ hash, id, fee, senders, recipients }) so existing saveTransaction works.
 */
export function mapBlockTxToAddressLatestShape(blockTx) {
    const senders = [];
    for (const input of blockTx.inputs || []) {
        for (const addr of input.addresses || []) {
            if (addr) senders.push({ address: addr });
        }
    }

    const recipients = [];
    for (const output of blockTx.outputs || []) {
        for (const addr of output.addresses || []) {
            if (!addr) continue;
            recipients.push({
                address: addr,
                value: {
                    amount: output.value?.amount ?? '0',
                    unit: output.value?.unit || 'BTC',
                },
            });
        }
    }

    return {
        id: blockTx.id || blockTx.hash,
        hash: blockTx.hash || blockTx.id,
        fee: blockTx.fee || { amount: '0' },
        senders,
        recipients,
        timestamp: blockTx.timestamp,
        positionInBlock: blockTx.positionInBlock,
        _source: 'block',
    };
}

/**
 * Fetch ALL transactions for one block height (paginated).
 * @param {'bitcoin'|'litecoin'|'dogecoin'|'bitcoin-cash'|'dash'} blockchain
 * @param {number} height
 * @returns {Promise<object[]>} address-latest-shaped items
 */
async function fetchBlockTxPage(blockchain, height, offset) {
    let lastErr;
    for (let attempt = 0; attempt < 3; attempt++) {
        try {
            const response = await cryptoApiClient.get(
                `/blocks/utxo/${blockchain}/mainnet/height/${height}/transactions`,
                {
                    params: { limit: PAGE_LIMIT, offset },
                    validateStatus: (s) => s < 500,
                    timeout: 60000,
                },
            );
            return assertOk(response, `${blockchain} block ${height} offset ${offset}`);
        } catch (err) {
            lastErr = err;
            const msg = String(err?.message || '');
            const retryable =
                msg.includes('ECONNRESET') ||
                msg.includes('ETIMEDOUT') ||
                msg.includes('socket hang up') ||
                msg.includes('HTTP 429') ||
                msg.includes('HTTP 503');
            if (!retryable || attempt === 2) throw err;
            await delay(500 * (attempt + 1));
        }
    }
    throw lastErr;
}

export async function fetchAllBlockTransactions(blockchain, height) {
    const out = [];
    let offset = 0;
    let total = Infinity;

    while (offset < total) {
        const data = await fetchBlockTxPage(blockchain, height, offset);
        total = Number.isFinite(data.total) ? data.total : (data.items?.length || 0);
        const items = Array.isArray(data.items) ? data.items : [];
        if (items.length === 0) break;

        for (const tx of items) {
            out.push(mapBlockTxToAddressLatestShape(tx));
        }
        offset += items.length;

        if (items.length < PAGE_LIMIT) break;
        if (PAGE_DELAY_MS > 0) await delay(PAGE_DELAY_MS);
    }

    return out;
}
