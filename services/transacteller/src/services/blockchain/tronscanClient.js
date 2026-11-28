import axios from 'axios';
import {
    fetchTrc20TransfersViaTronGrid,
    fetchTrxTransfersViaTronGrid,
} from './tronGridCheck.js';
import {
    fetchTrc20TransfersViaTatum,
    fetchTrxTransfersViaTatum,
} from './tatumTronCheck.js';
import {
    fetchTrc20TransfersViaQuicknode,
    fetchTrxTransfersViaQuicknode,
} from './quicknodeTronCheck.js';

const TRONSCAN_BASE = 'https://apilist.tronscanapi.com';
const MIN_INTERVAL_MS = parseInt(process.env.TRONSCAN_MIN_INTERVAL_MS || '1200', 10);
const MAX_RETRIES = parseInt(process.env.TRONSCAN_MAX_RETRIES || '4', 10);
/** On rate limit (429/403), fail over to another provider fast instead of long backoff. */
const RATE_LIMIT_RETRIES = parseInt(process.env.TRONSCAN_RATELIMIT_RETRIES || '0', 10);
const RETRY_BASE_MS = parseInt(process.env.TRONSCAN_RETRY_BASE_MS || '4000', 10);
const TRONGRID_FALLBACK = process.env.TRONGRID_FALLBACK !== 'false';
const TATUM_FALLBACK = process.env.TATUM_FALLBACK !== 'false';
const QUICKNODE_FALLBACK = process.env.QUICKNODE_FALLBACK !== 'false';

/**
 * Circuit breaker for the shared server IP. TronScan throttles per-IP, so once we
 * see a run of 429/403s the 6 API keys are useless — every call just wastes a slot
 * before failing over. When the breaker is OPEN we skip TronScan entirely and go
 * straight to TronGrid/Tatum, then probe again after a cooldown.
 */
const CB_THRESHOLD = parseInt(process.env.TRONSCAN_CB_THRESHOLD || '6', 10);
const CB_COOLDOWN_MS = parseInt(process.env.TRONSCAN_CB_COOLDOWN_MS || '60000', 10);

/**
 * Never skip an address: after every provider fails, retry the whole chain a few
 * more times (with a pause) before throwing. Cycle time is not a concern — coverage is.
 */
const CHAIN_RETRIES = parseInt(process.env.TRON_CHAIN_RETRIES || '3', 10);
const CHAIN_RETRY_DELAY_MS = parseInt(process.env.TRON_CHAIN_RETRY_DELAY_MS || '3000', 10);

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const DEFAULT_KEYS = [
    'abe30f51-f844-4d46-8093-75dcd9a4c472',
    '086348cb-67ca-45ca-baf2-9fd42dc86f1f',
    '907a1220-4eac-4d6a-877b-b50087d92e68',
    '17758b8b-01ff-4e5c-89ff-967660667585',
    '4101ee76-4dba-400b-9d1b-fda898b1d9f1',
    'db2df189-4948-4942-9b99-49a1de1178b4',
];

function loadApiKeys() {
    const fromEnv = process.env.TRON_API_KEYS;
    if (!fromEnv) return DEFAULT_KEYS;
    return fromEnv.split(',').map((k) => k.trim()).filter(Boolean);
}

/**
 * Parallel TronScan client: one in-flight request per API key (or TRONSCAN_CONCURRENCY).
 * Serial queues were causing 10–30+ minute TRX sweeps.
 */
class TronScanClient {
    constructor(apiKeys) {
        this.apiKeys = apiKeys.length > 0 ? apiKeys : DEFAULT_KEYS;
        const envConcurrency = parseInt(process.env.TRONSCAN_CONCURRENCY || '', 10);
        this.concurrency = Number.isFinite(envConcurrency) && envConcurrency > 0
            ? Math.min(envConcurrency, this.apiKeys.length)
            : Math.min(this.apiKeys.length, 4);

        /** @type {{ busy: boolean, lastAt: number, waiters: Array<() => void> }[]} */
        this.slots = Array.from({ length: this.concurrency }, () => ({
            busy: false,
            lastAt: 0,
            waiters: [],
        }));
        this.nextSlot = 0;

        // Circuit breaker state (per-IP rate-limit protection).
        this.rateLimitStreak = 0;
        this.circuitOpenUntil = 0;
        this.circuitOpen = false;

        const fallbacks = [
            TRONGRID_FALLBACK ? 'trongrid' : '',
            TATUM_FALLBACK ? 'tatum' : '',
            QUICKNODE_FALLBACK ? 'quicknode' : '',
        ].filter(Boolean);
        console.log(
            `[TronScan] ${this.apiKeys.length} keys, concurrency=${this.concurrency}, minInterval=${MIN_INTERVAL_MS}ms, fallbacks=[${fallbacks.join(',')}]`,
        );
    }

    /** Note a successful TronScan call — resets the breaker. */
    noteSuccess() {
        this.rateLimitStreak = 0;
        if (this.circuitOpen) {
            this.circuitOpen = false;
            this.circuitOpenUntil = 0;
            console.log('[TronScan] circuit CLOSED — TronScan reachable again');
        }
    }

    /** Note a rate-limit hit — may trip the breaker OPEN for a cooldown. */
    noteRateLimit() {
        this.rateLimitStreak += 1;
        if (!this.circuitOpen && this.rateLimitStreak >= CB_THRESHOLD) {
            this.circuitOpen = true;
            this.circuitOpenUntil = Date.now() + CB_COOLDOWN_MS;
            console.warn(
                `[TronScan] circuit OPEN — IP rate-limited (${this.rateLimitStreak} in a row). ` +
                `Skipping TronScan for ${Math.round(CB_COOLDOWN_MS / 1000)}s, using fallbacks.`,
            );
        }
    }

    /** True while the breaker is open (skip TronScan, go straight to fallbacks). */
    isCircuitOpen() {
        if (!this.circuitOpen) return false;
        if (Date.now() >= this.circuitOpenUntil) {
            // Half-open: allow one probe through to test recovery.
            this.circuitOpenUntil = Date.now() + CB_COOLDOWN_MS;
            return false;
        }
        return true;
    }

    getKeyCount() {
        return this.apiKeys.length;
    }

    acquireSlot() {
        return new Promise((resolve) => {
            for (let n = 0; n < this.slots.length; n++) {
                const i = (this.nextSlot + n) % this.slots.length;
                if (!this.slots[i].busy) {
                    this.slots[i].busy = true;
                    this.nextSlot = (i + 1) % this.slots.length;
                    resolve(i);
                    return;
                }
            }
            const i = this.nextSlot % this.slots.length;
            this.nextSlot = (i + 1) % this.slots.length;
            this.slots[i].waiters.push(() => {
                this.slots[i].busy = true;
                resolve(i);
            });
        });
    }

    releaseSlot(i) {
        const slot = this.slots[i];
        const next = slot.waiters.shift();
        if (next) {
            next();
        } else {
            slot.busy = false;
        }
    }

    async waitForKeyInterval(slotIndex) {
        const slot = this.slots[slotIndex];
        const waitMs = Math.max(0, slot.lastAt + MIN_INTERVAL_MS - Date.now());
        if (waitMs > 0) {
            await new Promise((r) => setTimeout(r, waitMs));
        }
        slot.lastAt = Date.now();
    }

    keyForSlot(slotIndex) {
        return this.apiKeys[slotIndex % this.apiKeys.length];
    }

    async get(path, params = {}, label = 'TronScan', options = {}) {
        return this.getWithRetry(path, params, label, options);
    }

    /**
     * @param {{ maxRetries?: number, rateLimitRetries?: number }} [options]
     * rateLimitRetries keeps 429/403 handling short so callers can fail over to
     * another provider (TronGrid / Tatum) instead of blocking a slot for many seconds.
     */
    async getWithRetry(path, params, label, options = {}) {
        const maxRetries = Number.isFinite(options.maxRetries) ? options.maxRetries : MAX_RETRIES;
        const rateLimitRetries = Number.isFinite(options.rateLimitRetries)
            ? options.rateLimitRetries
            : MAX_RETRIES;

        // Breaker open: skip TronScan without touching the network or a slot.
        if (this.isCircuitOpen()) {
            const rlError = new Error('rate limited (circuit open)');
            rlError.isRateLimit = true;
            rlError.suppressLog = true;
            throw rlError;
        }

        const slotIndex = await this.acquireSlot();
        let lastError;
        let rateLimitHits = 0;

        try {
            for (let attempt = 0; attempt <= maxRetries; attempt++) {
                await this.waitForKeyInterval(slotIndex);

                try {
                    const response = await axios.get(`${TRONSCAN_BASE}${path}`, {
                        params,
                        headers: { 'TRON-API-Key': this.keyForSlot(slotIndex) },
                        timeout: 20000,
                    });
                    this.noteSuccess();
                    return response.data;
                } catch (error) {
                    lastError = error;
                    const status = error.response?.status;

                    if (status === 429 || status === 403) {
                        rateLimitHits += 1;
                        this.noteRateLimit();
                        // Fail over quickly once we've hit the rate-limit budget.
                        if (rateLimitHits > rateLimitRetries) {
                            const rlError = new Error(`rate limited (${status})`);
                            rlError.isRateLimit = true;
                            // Once the breaker is open, stay quiet to avoid log spam.
                            rlError.suppressLog = this.circuitOpen;
                            throw rlError;
                        }
                        const backoff = RETRY_BASE_MS * rateLimitHits;
                        console.warn(
                            `[TronScan] ${label} rate limited (${status}), slot ${slotIndex + 1}/${this.concurrency}, retry in ${backoff}ms`,
                        );
                        await new Promise((r) => setTimeout(r, backoff));
                        continue;
                    }

                    throw error;
                }
            }

            throw lastError;
        } finally {
            this.releaseSlot(slotIndex);
        }
    }
}

export const tronScan = new TronScanClient(loadApiKeys());

function looksLikeTronScanFailure(data) {
    if (data == null) return true;
    if (typeof data === 'string') return true;
    if (data.success === false) return true;
    if (typeof data.message === 'string' && /error|fail|limit|denied/i.test(data.message)) {
        // Normal empty result is usually `{ data: [] }` without an error message
        if (!Array.isArray(data.data)) return true;
    }
    return false;
}

/**
 * Try providers in order (TronScan → TronGrid → Tatum) until one succeeds.
 * A single address hitting a rate limit fails over instead of breaking the sweep.
 *
 * @param {string} label
 * @param {Array<{ name: string, enabled: boolean, run: () => Promise<any> }>} providers
 */
const recoveredLogAt = new Map();
const RECOVERED_LOG_EVERY_MS = 30000;

function maybeLogRecovered(providerName) {
    const now = Date.now();
    const last = recoveredLogAt.get(providerName) || 0;
    if (now - last >= RECOVERED_LOG_EVERY_MS) {
        recoveredLogAt.set(providerName, now);
        console.log(`[TRON] serving TRON checks via ${providerName} (TronScan unavailable)`);
    }
}

/**
 * Spread load across the non-TronScan providers by round-robining which one is
 * tried first. This pulls Tatum in to share ~half the fallback traffic instead of
 * dumping everything on TronGrid, easing per-provider 429 pressure. TronScan stays
 * first (its own breaker skips it instantly when the IP is throttled).
 */
let fallbackRotation = 0;

function reorderProviders(providers) {
    const primary = providers.filter((p) => p.name === 'tronscan');
    const fallbacks = providers.filter((p) => p.name !== 'tronscan' && p.enabled);
    if (fallbacks.length > 1) {
        const shift = fallbackRotation++ % fallbacks.length;
        for (let i = 0; i < shift; i++) fallbacks.push(fallbacks.shift());
    }
    return [...primary, ...fallbacks];
}

async function tryProvidersOnce(label, providers) {
    let lastError;
    for (const provider of providers) {
        if (!provider.enabled) continue;
        try {
            const data = await provider.run();
            if (provider.name === 'tronscan' && looksLikeTronScanFailure(data)) {
                throw new Error(
                    typeof data?.message === 'string' ? data.message : 'invalid TronScan response',
                );
            }
            if (provider.name !== 'tronscan') {
                maybeLogRecovered(provider.name);
            }
            return { ok: true, data };
        } catch (error) {
            lastError = error;
            if (!error.suppressLog) {
                console.warn(`[TRON] ${label} ${provider.name} failed: ${error.message}`);
            }
        }
    }
    return { ok: false, error: lastError };
}

/**
 * Try providers (rotating primary) until one succeeds. If ALL fail, retry the whole
 * chain up to CHAIN_RETRIES times before throwing — an address is never skipped on a
 * transient outage; the caller's own retry queue is the final safety net.
 */
async function runWithFallbacks(label, providers) {
    let lastError;
    for (let round = 0; round <= CHAIN_RETRIES; round++) {
        const ordered = reorderProviders(providers);
        const result = await tryProvidersOnce(label, ordered);
        if (result.ok) return result.data;
        lastError = result.error;

        if (round < CHAIN_RETRIES) {
            console.warn(
                `[TRON] ${label} all providers failed (attempt ${round + 1}/${CHAIN_RETRIES + 1}) — retrying in ${CHAIN_RETRY_DELAY_MS}ms`,
            );
            await delay(CHAIN_RETRY_DELAY_MS);
        }
    }
    throw lastError || new Error(`${label}: all providers failed`);
}

export async function fetchTrxTransfers(address, params = {}) {
    const label = `TRX ${address.slice(0, 8)}...`;
    const limit = Number(params.limit) > 0 ? Number(params.limit) : 15;

    return runWithFallbacks(label, [
        {
            name: 'tronscan',
            enabled: true,
            run: () =>
                tronScan.get(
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
                        ...params,
                        limit,
                    },
                    label,
                    { rateLimitRetries: RATE_LIMIT_RETRIES },
                ),
        },
        {
            name: 'trongrid',
            enabled: TRONGRID_FALLBACK,
            run: () => fetchTrxTransfersViaTronGrid(address, { limit }),
        },
        {
            name: 'tatum',
            enabled: TATUM_FALLBACK,
            run: () => fetchTrxTransfersViaTatum(address, { limit }),
        },
        {
            name: 'quicknode',
            enabled: QUICKNODE_FALLBACK,
            run: () => fetchTrxTransfersViaQuicknode(address, { limit }),
        },
    ]);
}

export async function fetchTrc20Transfers(address, trc20Id, params = {}) {
    const label = `TRC20 ${address.slice(0, 8)}...`;
    const limit = Number(params.limit) > 0 ? Number(params.limit) : 15;

    return runWithFallbacks(label, [
        {
            name: 'tronscan',
            enabled: true,
            run: () =>
                tronScan.get(
                    '/api/transfer/trc20',
                    {
                        address,
                        trc20Id,
                        start: 0,
                        limit,
                        direction: 0,
                        reverse: true,
                        db_version: 1,
                        ...params,
                        limit,
                    },
                    label,
                    { rateLimitRetries: RATE_LIMIT_RETRIES },
                ),
        },
        {
            name: 'trongrid',
            enabled: TRONGRID_FALLBACK,
            run: () => fetchTrc20TransfersViaTronGrid(address, trc20Id, { limit }),
        },
        {
            name: 'tatum',
            enabled: TATUM_FALLBACK,
            run: () => fetchTrc20TransfersViaTatum(address, trc20Id, { limit }),
        },
        {
            name: 'quicknode',
            enabled: QUICKNODE_FALLBACK,
            run: () => fetchTrc20TransfersViaQuicknode(address, trc20Id, { limit }),
        },
    ]);
}

export async function fetchTransactionInfo(hash) {
    return tronScan.get('/api/transaction-info', { hash }, `tx ${hash.slice(0, 8)}...`);
}
