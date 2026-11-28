import { getMonitoringAddressEntries } from '../database/addressRepository.js';
import { recordFailure, recordSuccess } from './monitorHealth.js';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** @type {Map<string, NodeJS.Timeout>} */
const pendingRetries = new Map();

/** @type {Map<string, number>} */
const rotateOffsets = new Map();

function parseRetryDelays() {
    const raw = process.env.MONITOR_RETRY_DELAYS_MS || '8000,20000,45000';
    const delays = raw
        .split(',')
        .map((v) => parseInt(v.trim(), 10))
        .filter((n) => Number.isFinite(n) && n > 0);
    return delays.length > 0 ? delays : [8000, 20000, 45000];
}

const RETRY_DELAYS_MS = parseRetryDelays();

function retryKey(checker, addressId) {
    return `${checker}:${addressId}`;
}

/**
 * After a failed poll, recheck this address on a faster schedule with backoff.
 * Shared across all checkers that use forEachMonitoredAddress.
 */
function scheduleFailedAddressRetry({
    network,
    checker,
    entry,
    handler,
    attempt = 1,
}) {
    const key = retryKey(checker, entry.id);
    const delayMs = RETRY_DELAYS_MS[attempt - 1];
    if (!delayMs) {
        console.warn(
            `[${checker}] Address #${entry.id} exhausted ${RETRY_DELAYS_MS.length} fast retries — waiting for next normal cycle`,
        );
        return;
    }

    // Already queued for this address+checker
    if (pendingRetries.has(key)) {
        return;
    }

    console.warn(
        `[${checker}] Scheduling fast retry #${attempt}/${RETRY_DELAYS_MS.length} for address #${entry.id} in ${delayMs}ms`,
    );

    const timer = setTimeout(async () => {
        pendingRetries.delete(key);
        try {
            await handler(entry.address, entry);
            await recordSuccess({ addressId: entry.id, network, checker });
            console.log(`[${checker}] Fast retry succeeded for address #${entry.id}`);
        } catch (error) {
            const message = error?.message || String(error);
            await recordFailure({ addressId: entry.id, network, checker, message });
            console.error(`[${checker}] Fast retry #${attempt} failed for address #${entry.id}:`, message);
            scheduleFailedAddressRetry({
                network,
                checker,
                entry,
                handler,
                attempt: attempt + 1,
            });
        }
    }, delayMs);

    // Don't keep process alive solely for retries
    if (typeof timer.unref === 'function') {
        timer.unref();
    }

    pendingRetries.set(key, timer);
}

async function runOneAddress({ network, checker, entry, handler, retryOnFail }) {
    try {
        await handler(entry.address, entry);
        await recordSuccess({ addressId: entry.id, network, checker });
        const key = retryKey(checker, entry.id);
        const pending = pendingRetries.get(key);
        if (pending) {
            clearTimeout(pending);
            pendingRetries.delete(key);
        }
        return { ok: true };
    } catch (error) {
        const message = error?.message || String(error);
        await recordFailure({ addressId: entry.id, network, checker, message });
        console.error(`[${checker}] Address #${entry.id} failed:`, message);

        if (retryOnFail) {
            scheduleFailedAddressRetry({
                network,
                checker,
                entry,
                handler,
                attempt: 1,
            });
        }
        return {
            ok: false,
            failure: {
                id: entry.id,
                address: entry.address,
                label: entry.label || '',
                message,
            },
        };
    }
}

/**
 * Run a per-address handler and record health for each wallet.
 * Failed addresses are re-queued for faster backup polls (see MONITOR_RETRY_DELAYS_MS).
 *
 * @param {{
 *   network: string,
 *   checker: string,
 *   delayMs?: number,
 *   retryOnFail?: boolean,
 *   filter?: (entry: { id: number, address: string, label: string }) => boolean,
 *   rotate?: boolean,
 *   concurrency?: number,
 * }} options
 * @param {(address: string, entry: { id: number, address: string, label: string }) => Promise<void>} handler
 * @returns {Promise<{ checked: number, failed: number, failures: Array<{ id: number, address: string, label: string, message: string }> }>}
 */
export async function forEachMonitoredAddress(
    {
        network,
        checker,
        delayMs = 3000,
        retryOnFail = true,
        filter,
        rotate = true,
        concurrency = 1,
    },
    handler,
) {
    let entries = await getMonitoringAddressEntries(network);
    if (typeof filter === 'function') {
        entries = entries.filter(filter);
    }

    if (rotate && entries.length > 0) {
        const key = `rotate:${checker}`;
        const offset = (rotateOffsets.get(key) || 0) % entries.length;
        rotateOffsets.set(key, offset + 1);
        entries = [...entries.slice(offset), ...entries.slice(0, offset)];
    }

    if (entries.length === 0) {
        return { checked: 0, failed: 0, failures: [] };
    }

    const poolSize = Math.max(1, Math.min(concurrency, entries.length));
    /** @type {Array<{ id: number, address: string, label: string, message: string }>} */
    const failures = [];
    let nextIndex = 0;

    async function worker() {
        while (nextIndex < entries.length) {
            const i = nextIndex++;
            const entry = entries[i];
            const result = await runOneAddress({
                network,
                checker,
                entry,
                handler,
                retryOnFail,
            });
            if (!result.ok && result.failure) failures.push(result.failure);
            if (delayMs > 0 && nextIndex < entries.length) {
                await delay(delayMs);
            }
        }
    }

    await Promise.all(Array.from({ length: poolSize }, () => worker()));

    return { checked: entries.length, failed: failures.length, failures };
}

/**
 * Pause after a full EVM sweep (ms).
 * Set EVM_CYCLE_GAP_MS for every EVM chain, or ETH_CYCLE_GAP_MS / ARB_CYCLE_GAP_MS / …
 */
export function evmCycleGapMs(network, fallback = 25000) {
    const chainKey = `${String(network || 'EVM').toUpperCase()}_CYCLE_GAP_MS`;
    const raw = process.env[chainKey] || process.env.EVM_CYCLE_GAP_MS || String(fallback);
    const n = parseInt(raw, 10);
    if (!Number.isFinite(n) || n < 1000) return fallback;
    return n;
}

/**
 * Non-overlapping monitor loop: finish sweep → pause gapMs → next.
 * Replaces setInterval stacking that left wallets unchecked for tens of minutes.
 * If `run` returns `{ nextGapMs }`, that pause is used for the following wait only.
 *
 * @param {{
 *   name: string,
 *   run: () => Promise<{ nextGapMs?: number } | void> | void,
 *   gapMs?: number,
 *   initialDelayMs?: number,
 * }} options
 */
export function startMonitorLoop({ name, run, gapMs = 20000, initialDelayMs = 2500 }) {
    let scheduled = false;

    const scheduleNext = (waitMs = gapMs) => {
        if (scheduled) return;
        scheduled = true;
        setTimeout(() => {
            scheduled = false;
            void tick();
        }, Math.max(1000, waitMs));
    };

    const tick = async () => {
        const started = Date.now();
        let nextGap = gapMs;
        try {
            const result = await run();
            if (result && Number.isFinite(result.nextGapMs) && result.nextGapMs > 0) {
                nextGap = result.nextGapMs;
            }
        } catch (error) {
            console.error(`[${name}] cycle error:`, error?.message || error);
        } finally {
            const elapsed = Date.now() - started;
            if (nextGap !== gapMs) {
                console.warn(
                    `[${name}] Sweep finished in ${elapsed}ms — cooling down ${Math.round(nextGap / 1000)}s before next sweep`,
                );
            } else {
                console.log(`[${name}] Sweep finished in ${elapsed}ms`);
            }
            scheduleNext(nextGap);
        }
    };

    setTimeout(() => void tick(), Math.max(0, initialDelayMs));
}
