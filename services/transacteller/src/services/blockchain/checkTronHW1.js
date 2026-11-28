import {
    ensureTronTrxTransferSchema,
    fetchTrxLimit,
    monitorTrxForAddress,
    applyTrxTransfers,
} from './checkTronTrx.js';
import {
    fetchUsdtLimit,
    monitorTrc20ForAddress,
    applyTrc20Transfers,
    USDT_TRC20,
} from './checkTronTrc20.js';
import { getMonitoringAddressEntries } from '../database/addressRepository.js';
import { forEachMonitoredAddress, startMonitorLoop } from '../monitoring/monitorRunner.js';
import { recordFailure, recordSuccess } from '../monitoring/monitorHealth.js';
import { scanWatchedAddressesViaQuicknode } from './quicknodeTronCheck.js';
import { sendMessageToTelegram } from '../../bot/bot.js';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Pace per-address history so TronScan/TronGrid are not hammered.
 * Defaults favour coverage over speed (TRON-only).
 */
const ADDRESS_DELAY_MS = Math.max(
    0,
    parseInt(process.env.TRON_ADDRESS_DELAY_MS || '2000', 10) || 2000,
);
const ADDRESS_CONCURRENCY = Math.max(
    1,
    parseInt(process.env.TRON_ADDRESS_CONCURRENCY || '1', 10) || 1,
);
/** Normal pause between successful sweeps (ms). */
const CYCLE_GAP_MS = parseInt(process.env.TRON_CYCLE_GAP_MS || '30000', 10);
/** After any hard address failure: rest then full TRON rerun (default 10 min). */
const FAILURE_REST_MS = Math.max(
    60_000,
    parseInt(process.env.TRON_FAILURE_REST_MS || '600000', 10) || 600_000,
);

const QUICKNODE_PRIMARY = process.env.QUICKNODE_PRIMARY !== 'false';
/**
 * How often to run paced per-address history (TronScan→…).
 * Default every sweep so nothing is skipped under rate-limit pressure.
 */
const HISTORY_EVERY_N = Math.max(1, parseInt(process.env.TRON_HISTORY_EVERY_N || '1', 10) || 1);

const HW_TRX_WALLET = process.env.TRON_HW_TRX_WALLET || '';
const HW_TOKEN_WALLET = process.env.TRON_HW_TOKEN_WALLET || '';

let sweepCount = 0;

function isHwWallet(address) {
    const normalized = address?.toLowerCase();
    return (
        normalized === HW_TRX_WALLET.toLowerCase() ||
        normalized === HW_TOKEN_WALLET.toLowerCase()
    );
}

function maskAddress(address) {
    const a = String(address || '');
    if (a.length <= 12) return a;
    return `${a.slice(0, 6)}…${a.slice(-4)}`;
}

/**
 * @param {Array<{ address?: string, label?: string, message?: string, role?: string }>} failures
 */
async function notifyTronCheckFailures(failures) {
    if (!failures.length) return;

    const lines = failures.slice(0, 25).map((f, i) => {
        const who = f.label || f.role || maskAddress(f.address);
        const err = String(f.message || 'unknown').slice(0, 120).replace(/[`_*[\]]/g, '');
        return `${i + 1}. \`${maskAddress(f.address)}\` (${who}): ${err}`;
    });
    const extra =
        failures.length > 25 ? `\n…and ${failures.length - 25} more` : '';

    const msg =
        `*TRON check failed*\n` +
        `${failures.length} address(es) could not be checked after all providers/retries.\n` +
        `Resting *${Math.round(FAILURE_REST_MS / 60000)} min*, then full TRON rerun.\n\n` +
        `${lines.join('\n')}${extra}`;

    try {
        await sendMessageToTelegram(msg);
        console.warn(`[TRON] Telegram alert sent for ${failures.length} failed address(es)`);
    } catch (err) {
        console.error('[TRON] Failed to send Telegram alert:', err.message);
    }
}

/**
 * @returns {Promise<Array<{ address: string, label: string, message: string, role: string }>>}
 */
async function monitorHwWallets(trxLimit, usdtLimit) {
    /** @type {Array<{ address: string, label: string, message: string, role: string }>} */
    const failures = [];

    try {
        await monitorTrxForAddress(HW_TRX_WALLET, trxLimit);
        await recordHwWalletHealth(HW_TRX_WALLET, true);
    } catch (error) {
        const message = error?.message || String(error);
        console.error('[TRON] HW TRX wallet poll failed:', message);
        await recordHwWalletHealth(HW_TRX_WALLET, false, message);
        failures.push({
            address: HW_TRX_WALLET,
            label: 'HW TRX',
            role: 'HW_TRX',
            message,
        });
    }

    if (ADDRESS_DELAY_MS > 0) await delay(ADDRESS_DELAY_MS);

    try {
        await monitorTrc20ForAddress(HW_TOKEN_WALLET, usdtLimit, USDT_TRC20, 'USDT');
        await monitorTrxForAddress(HW_TOKEN_WALLET, trxLimit);
        await recordHwWalletHealth(HW_TOKEN_WALLET, true);
    } catch (error) {
        const message = error?.message || String(error);
        console.error('[TRON] HW token wallet poll failed:', message);
        await recordHwWalletHealth(HW_TOKEN_WALLET, false, message);
        failures.push({
            address: HW_TOKEN_WALLET,
            label: 'HW USDT',
            role: 'HW_TOKEN',
            message,
        });
    }

    return failures;
}

async function recordHwWalletHealth(address, ok, message = '') {
    const entries = await getMonitoringAddressEntries('TRX');
    const entry = entries.find((e) => e.address?.toLowerCase() === address.toLowerCase());
    if (!entry) return;
    if (ok) {
        await recordSuccess({ addressId: entry.id, network: 'TRX', checker: 'trx-hw' });
    } else {
        await recordFailure({
            addressId: entry.id,
            network: 'TRX',
            checker: 'trx-hw',
            message: message || 'HW wallet poll failed',
        });
    }
}

/**
 * Per-address history — serial + delay; no fire-and-forget retries
 * (provider chain already retries inside tronscanClient).
 */
async function monitorAddressesViaHistoryApis(trxLimit, usdtLimit, { includeHw = false } = {}) {
    return forEachMonitoredAddress(
        {
            network: 'TRX',
            checker: 'trx-hw',
            delayMs: ADDRESS_DELAY_MS,
            concurrency: ADDRESS_CONCURRENCY,
            rotate: true,
            retryOnFail: false,
            filter: includeHw ? undefined : (entry) => !isHwWallet(entry.address),
        },
        async (address) => {
            await monitorTrxForAddress(address, trxLimit);
            if (ADDRESS_DELAY_MS > 0) await delay(Math.min(ADDRESS_DELAY_MS, 500));
            await monitorTrc20ForAddress(address, usdtLimit, USDT_TRC20, 'USDT');
        },
    );
}

async function monitorAllViaQuicknodeScan(trxLimit, usdtLimit) {
    const entries = await getMonitoringAddressEntries('TRX');
    if (entries.length === 0) {
        console.log('[TRON] QuickNode scan: no TRX addresses');
        return { ok: true, matched: 0, addresses: 0 };
    }

    const addresses = entries.map((e) => e.address);
    const started = Date.now();
    const scan = await scanWatchedAddressesViaQuicknode(addresses, {
        trc20Id: USDT_TRC20,
        limitPerAddress: 50,
    });

    let matchedAddresses = 0;
    let trxHits = 0;
    let usdtHits = 0;

    for (const entry of entries) {
        const bucket = scan.byAddress.get(entry.address.toLowerCase()) || { trx: [], usdt: [] };
        if (bucket.trx.length || bucket.usdt.length) matchedAddresses += 1;
        trxHits += bucket.trx.length;
        usdtHits += bucket.usdt.length;

        applyTrxTransfers(entry.address, bucket.trx, trxLimit);
        applyTrc20Transfers(entry.address, bucket.usdt, usdtLimit, USDT_TRC20, 'USDT');

        await recordSuccess({ addressId: entry.id, network: 'TRX', checker: 'trx-hw' });
    }

    console.log(
        `[TRON] QuickNode scan: tip=${scan.tip} blocks=${scan.blocksScanned} ` +
            `addresses=${entries.length} matched=${matchedAddresses} ` +
            `trxTx=${trxHits} usdtTx=${usdtHits} in ${Date.now() - started}ms`,
    );

    return { ok: true, matched: matchedAddresses, addresses: entries.length };
}

/**
 * @param {Array<{ address?: string, label?: string, message?: string, role?: string }>} failures
 * @returns {Promise<{ nextGapMs?: number }>}
 */
async function finishWithFailures(failures) {
    if (!failures.length) return {};
    console.warn(`[TRON] ${failures.length} address(es) failed after all retries`);
    await notifyTronCheckFailures(failures);
    return { nextGapMs: FAILURE_REST_MS };
}

async function startMonitoring() {
    let trxLimit = 0;
    let usdtLimit = 0;
    try {
        await ensureTronTrxTransferSchema();
        [trxLimit, usdtLimit] = await Promise.all([fetchTrxLimit(), fetchUsdtLimit()]);
    } catch (error) {
        console.error('[TRON] Failed to load limits:', error.message);
        await notifyTronCheckFailures([
            { address: 'n/a', label: 'limits/schema', message: error.message },
        ]);
        return { nextGapMs: FAILURE_REST_MS };
    }

    sweepCount += 1;
    const runHistoryBackup = sweepCount === 1 || sweepCount % HISTORY_EVERY_N === 0;
    /** @type {Array<{ address?: string, label?: string, message?: string, role?: string }>} */
    const failures = [];

    if (QUICKNODE_PRIMARY) {
        let quicknodeOk = false;
        try {
            await monitorAllViaQuicknodeScan(trxLimit, usdtLimit);
            quicknodeOk = true;
        } catch (error) {
            console.warn(
                '[TRON] QuickNode shared scan failed — falling back to per-address APIs:',
                error.message,
            );
        }

        const hwFailures = await monitorHwWallets(trxLimit, usdtLimit);
        failures.push(...hwFailures);

        // Always paced history when QN failed; otherwise on HISTORY_EVERY_N cadence.
        if (!quicknodeOk || runHistoryBackup) {
            if (!quicknodeOk) {
                console.log('[TRON] Per-address fallback after QuickNode failure');
            } else {
                console.log(
                    `[TRON] History sweep #${sweepCount} (every ${HISTORY_EVERY_N}) ` +
                        `concurrency=${ADDRESS_CONCURRENCY} delayMs=${ADDRESS_DELAY_MS}`,
                );
            }
            try {
                const history = await monitorAddressesViaHistoryApis(trxLimit, usdtLimit, {
                    includeHw: false,
                });
                failures.push(...(history.failures || []));
            } catch (error) {
                console.error('[TRON] History/fallback sweep failed:', error.message);
                failures.push({
                    address: 'history',
                    label: 'history sweep',
                    message: error.message,
                });
            }
        }

        return finishWithFailures(failures);
    }

    // Legacy mode: per-address only.
    const hwFailures = await monitorHwWallets(trxLimit, usdtLimit);
    failures.push(...hwFailures);
    try {
        const history = await monitorAddressesViaHistoryApis(trxLimit, usdtLimit, {
            includeHw: false,
        });
        failures.push(...(history.failures || []));
    } catch (error) {
        console.error('[TRON] Error monitoring other addresses:', error.message);
        failures.push({
            address: 'history',
            label: 'history sweep',
            message: error.message,
        });
    }

    return finishWithFailures(failures);
}

/** Non-overlapping sweeps: finish → pause → next (or 10 min rest after hard fails). */
export const initTrxTX = (cycleGapMs = CYCLE_GAP_MS) => {
    console.log(
        `[TRON] init: primary=${QUICKNODE_PRIMARY ? 'quicknode-shared-scan' : 'per-address'} ` +
            `gapMs=${cycleGapMs} historyEvery=${HISTORY_EVERY_N} ` +
            `addrDelayMs=${ADDRESS_DELAY_MS} concurrency=${ADDRESS_CONCURRENCY} ` +
            `failureRestMs=${FAILURE_REST_MS}`,
    );
    startMonitorLoop({
        name: 'TRON',
        run: startMonitoring,
        gapMs: cycleGapMs,
        initialDelayMs: 2500,
    });
};
