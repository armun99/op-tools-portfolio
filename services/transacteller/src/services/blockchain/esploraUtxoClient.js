/**
 * Generic Esplora HTTP client for UTXO chains (BTC, LTC, …).
 * Used by free public explorers (Blockstream, litecoinspace, …).
 */
import axios from 'axios';
import { Agent as HttpAgent } from 'node:http';
import { Agent as HttpsAgent } from 'node:https';

const httpAgent = new HttpAgent({ family: 4, keepAlive: true });
const httpsAgent = new HttpsAgent({ family: 4, keepAlive: true });
const TX_PAGE = 25;
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * @param {{ base: string, delayMs?: number, unit?: string, label?: string, maxRetries?: number, timeoutMs?: number }} opts
 */
export function createEsploraClient(opts) {
    const base = String(opts.base || '').replace(/\/$/, '');
    const delayMs = Math.max(0, opts.delayMs ?? 80);
    const unit = opts.unit || 'BTC';
    const label = opts.label || 'Esplora';
    const maxRetries = Math.max(0, opts.maxRetries ?? 7);
    const timeoutMs = Math.max(5000, opts.timeoutMs ?? 60000);

    if (!base) throw new Error(`${label}: API base URL is empty`);

    const client = axios.create({
        baseURL: base,
        timeout: timeoutMs,
        httpAgent,
        httpsAgent,
        headers: { Accept: 'application/json' },
        validateStatus: (s) => s < 500,
    });

    async function get(path, pathLabel = path) {
        let lastErr;
        for (let attempt = 0; attempt <= maxRetries; attempt++) {
            try {
                if (delayMs) await delay(delayMs);
                const res = await client.get(path);
                if (res.status === 429) {
                    await delay(2000 * (attempt + 1));
                    continue;
                }
                if (res.status !== 200) {
                    throw new Error(`${label} HTTP ${res.status} for ${pathLabel}`);
                }
                return res.data;
            } catch (err) {
                lastErr = err;
                const status = err.response?.status;
                const code = err.code || '';
                const retryable =
                    status === 429 ||
                    code === 'ECONNRESET' ||
                    code === 'ETIMEDOUT' ||
                    code === 'ECONNABORTED' ||
                    code === 'ENOTFOUND' ||
                    code === 'EAI_AGAIN';
                if (retryable && attempt < maxRetries) {
                    await delay(Math.min(8000, 500 * 2 ** attempt));
                    continue;
                }
                throw err;
            }
        }
        throw lastErr;
    }

    function mapTxToSaveShape(tx) {
        const senders = [];
        for (const vin of tx.vin || []) {
            const a = vin.prevout?.scriptpubkey_address;
            if (a) senders.push({ address: a });
        }

        const recipients = [];
        for (const vout of tx.vout || []) {
            const a = vout.scriptpubkey_address;
            if (!a) continue;
            const sats = Number(vout.value || 0);
            recipients.push({
                address: a,
                value: {
                    amount: String(sats / 1e8),
                    unit,
                },
            });
        }

        const feeSats = Number(tx.fee || 0);

        return {
            id: tx.txid,
            hash: tx.txid,
            fee: { amount: String(feeSats / 1e8), unit },
            senders,
            recipients,
            _source: 'esplora',
            _height: tx.status?.block_height,
        };
    }

    return {
        getBase: () => base,

        async fetchTipHeight() {
            const data = await get('/blocks/tip/height', 'tip height');
            const tip = typeof data === 'number' ? data : parseInt(String(data).trim(), 10);
            if (!Number.isFinite(tip)) throw new Error(`${label}: bad tip height ${data}`);
            return tip;
        },

        async fetchBlockHash(height) {
            return String(await get(`/block-height/${height}`, `height ${height}`)).trim();
        },

        /**
         * @returns {Promise<{ hash: string, txs: object[] }>}
         */
        async fetchBlockTransactions(height) {
            const hash = await this.fetchBlockHash(height);
            const txs = [];
            let start = 0;
            for (;;) {
                const path =
                    start === 0 ? `/block/${hash}/txs` : `/block/${hash}/txs/${start}`;
                const page = await get(path, `block ${height} txs@${start}`);
                if (!Array.isArray(page) || page.length === 0) break;
                for (const tx of page) {
                    txs.push(mapTxToSaveShape(tx));
                }
                if (page.length < TX_PAGE) break;
                start += page.length;
            }
            return { hash, txs };
        },
    };
}
