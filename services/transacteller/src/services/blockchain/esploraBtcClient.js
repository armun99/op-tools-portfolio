/**
 * Free Bitcoin Esplora with multi-host failover.
 * Primary: Blockstream · fallback: mempool.space (configurable).
 *
 * Per-host retries are short so we fail over quickly instead of hanging ~8 minutes.
 */
import { createEsploraClient } from './esploraUtxoClient.js';

const DELAY_MS = Math.max(0, parseInt(process.env.BTC_ESPLORA_DELAY_MS || '100', 10) || 100);
const TIMEOUT_MS = Math.max(5000, parseInt(process.env.BTC_ESPLORA_TIMEOUT_MS || '25000', 10) || 25000);
const HOST_RETRIES = Math.max(0, parseInt(process.env.BTC_ESPLORA_HOST_RETRIES || '1', 10) || 1);

function parseBases() {
    const raw =
        process.env.BTC_ESPLORA_BASES ||
        [
            process.env.BTC_ESPLORA_BASE || process.env.MEMPOOL_API_BASE || 'https://blockstream.info/api',
            'https://mempool.space/api',
        ].join(',');
    const list = raw
        .split(',')
        .map((s) => s.trim().replace(/\/$/, ''))
        .filter(Boolean);
    return [...new Set(list)];
}

const BASES = parseBases();
/** @type {ReturnType<typeof createEsploraClient>[]} */
const clients = BASES.map((base, i) =>
    createEsploraClient({
        base,
        delayMs: DELAY_MS,
        timeoutMs: TIMEOUT_MS,
        maxRetries: HOST_RETRIES,
        unit: 'BTC',
        label: `Esplora-BTC[${i}:${base.replace(/^https?:\/\//, '')}]`,
    }),
);

let preferredIndex = 0;

export function getEsploraBase() {
    return clients[preferredIndex]?.getBase() || BASES[0] || '';
}

export function getEsploraBases() {
    return [...BASES];
}

async function withFailover(fnName, ...args) {
    if (clients.length === 0) throw new Error('Esplora-BTC: no API bases configured');

    let lastErr;
    const order = [];
    for (let i = 0; i < clients.length; i++) {
        order.push((preferredIndex + i) % clients.length);
    }

    for (const idx of order) {
        const client = clients[idx];
        try {
            const result = await client[fnName](...args);
            if (idx !== preferredIndex) {
                console.log(`[BTC] Esplora failover → ${client.getBase()}`);
                preferredIndex = idx;
            }
            return result;
        } catch (err) {
            lastErr = err;
            console.warn(
                `[BTC] Esplora ${client.getBase()} ${fnName} failed: ${err?.message || err}`,
            );
        }
    }
    throw lastErr || new Error('Esplora-BTC: all hosts failed');
}

/** Fast connectivity probe used by test scripts. */
export async function probeEsploraHosts() {
    const results = [];
    for (const client of clients) {
        const started = Date.now();
        try {
            const tip = await client.fetchTipHeight();
            results.push({
                base: client.getBase(),
                ok: true,
                tip,
                ms: Date.now() - started,
            });
        } catch (err) {
            results.push({
                base: client.getBase(),
                ok: false,
                error: err?.message || String(err),
                ms: Date.now() - started,
            });
        }
    }
    const firstOk = results.findIndex((r) => r.ok);
    if (firstOk >= 0) preferredIndex = firstOk;
    return results;
}

export async function fetchEsploraTipHeight() {
    return withFailover('fetchTipHeight');
}

export async function fetchEsploraBlockTransactions(height) {
    return withFailover('fetchBlockTransactions', height);
}
