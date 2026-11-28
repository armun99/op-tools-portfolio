/**
 * Dedicated TronScan client for spending-wallet fee collection (chain-fee).
 * Uses CHAIN_FEE_TRON_API_KEYS so it does not share quota with main Transacteller TRON_API_KEYS.
 */
import axios from 'axios';

const TRONSCAN_BASE = 'https://apilist.tronscanapi.com';
const MIN_INTERVAL_MS = parseInt(process.env.CHAIN_FEE_TRONSCAN_MIN_INTERVAL_MS || '800', 10);
const USDT_TRC20 = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';

function loadChainFeeKeys() {
    const raw = process.env.CHAIN_FEE_TRON_API_KEYS?.trim();
    if (!raw) return [];
    // Preserve order; drop empty; keep duplicates only once for rotation
    const seen = new Set();
    const keys = [];
    for (const part of raw.split(',')) {
        const k = part.trim();
        if (!k || seen.has(k)) continue;
        seen.add(k);
        keys.push(k);
    }
    return keys;
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class ChainFeeTronScanClient {
    constructor(apiKeys) {
        this.apiKeys = apiKeys;
        this.keyIndex = 0;
        this.lastAt = 0;
        if (apiKeys.length) {
            console.log(
                `[chain-fee TronScan] ${apiKeys.length} dedicated key(s) for spend-wallet fee checks`,
            );
        } else {
            console.warn(
                '[chain-fee TronScan] CHAIN_FEE_TRON_API_KEYS not set — spend fee checker has no TronScan keys',
            );
        }
    }

    nextKey() {
        if (!this.apiKeys.length) {
            throw new Error('CHAIN_FEE_TRON_API_KEYS is empty');
        }
        const key = this.apiKeys[this.keyIndex % this.apiKeys.length];
        this.keyIndex += 1;
        return key;
    }

    async get(path, params = {}, label = 'chain-fee') {
        const wait = MIN_INTERVAL_MS - (Date.now() - this.lastAt);
        if (wait > 0) await delay(wait);

        let lastError;
        for (let attempt = 0; attempt < Math.max(this.apiKeys.length, 2); attempt++) {
            const key = this.nextKey();
            this.lastAt = Date.now();
            try {
                const response = await axios.get(`${TRONSCAN_BASE}${path}`, {
                    params,
                    headers: { 'TRON-API-Key': key },
                    timeout: 20000,
                });
                return response.data;
            } catch (error) {
                lastError = error;
                const status = error.response?.status;
                if (status === 429 || status === 403) {
                    console.warn(
                        `[chain-fee TronScan] ${label} rate-limited (${status}), rotating key…`,
                    );
                    await delay(1500);
                    continue;
                }
                throw error;
            }
        }
        throw lastError || new Error(`[chain-fee TronScan] ${label} failed`);
    }
}

const keys = loadChainFeeKeys();
export const chainFeeTronScan = new ChainFeeTronScanClient(keys);

export function hasChainFeeTronKeys() {
    return keys.length > 0;
}

export async function fetchTrxTransfersForSpendFee(address, { limit = 10 } = {}) {
    return chainFeeTronScan.get(
        '/api/transfer/trx',
        {
            address,
            start: 0,
            limit,
            direction: 0,
            reverse: true,
            fee: true,
            db_version: 1,
            start_timestamp: '',
            end_timestamp: '',
        },
        `trx ${String(address).slice(-6)}`,
    );
}

export async function fetchTrc20TransfersForSpendFee(
    address,
    trc20Id = USDT_TRC20,
    { limit = 10 } = {},
) {
    return chainFeeTronScan.get(
        '/api/transfer/trc20',
        {
            address,
            trc20Id,
            start: 0,
            limit,
            direction: 0,
            reverse: true,
            db_version: 1,
        },
        `trc20 ${String(address).slice(-6)}`,
    );
}

export async function fetchTransactionInfoForSpendFee(hash) {
    return chainFeeTronScan.get('/api/transaction-info', { hash }, `tx ${String(hash).slice(0, 8)}`);
}

export { USDT_TRC20 };
