import {
    getSnapshotQuietWindowConfig,
    waitOutSnapshotQuietWindow,
} from '@op-tools/snapshot-quiet-window';
import { db } from '../db/db.js';
import { sendMessageToTelegram } from '../telegram/messageHandler.js';
import { sendMattermostNotification } from '../telegram/mattermost.js';
import { buildLowBalanceAlert } from './alertMessages.js';
import { fetchBalance } from './balanceFetchers.js';

const SYNC_MS = 60_000;
const DEFAULT_POLL_MS = 300_000;
const MIN_POLL_MS = 60_000;
const ERROR_RETRY_MAX = 3;
const ERROR_RETRY_BASE_MS = 30_000;
/** TronScan 429 — wait much longer; short retries make the limit worse. */
const RATE_LIMIT_RETRY_BASE_MS = 120_000;

/** @type {Map<number, NodeJS.Timeout>} */
const timers = new Map();

/** @type {Map<number, NodeJS.Timeout>} */
const retryTimers = new Map();

/** @type {Set<number>} */
const inFlight = new Set();

function clearRetryTimer(id) {
    const timer = retryTimers.get(id);
    if (timer) {
        clearTimeout(timer);
        retryTimers.delete(id);
    }
}

function isRateLimitError(error) {
    const status = error?.response?.status;
    const text = [
        error?.message,
        error?.response?.data?.message,
        typeof error?.response?.data === 'string' ? error.response.data : '',
    ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
    return status === 429 || text.includes('rate limit') || text.includes('max calls');
}

function scheduleErrorRetry(id, attempt, { rateLimited = false } = {}) {
    clearRetryTimer(id);

    if (attempt > ERROR_RETRY_MAX) {
        console.error(
            `[BalanceGuard] Monitor #${id} — giving up after ${ERROR_RETRY_MAX} retries this cycle`,
        );
        return;
    }

    const base = rateLimited ? RATE_LIMIT_RETRY_BASE_MS : ERROR_RETRY_BASE_MS;
    const delayMs = base * attempt;
    console.log(
        `[BalanceGuard] Monitor #${id} — scheduling retry ${attempt}/${ERROR_RETRY_MAX} in ${delayMs / 1000}s` +
            (rateLimited ? ' (rate-limit backoff)' : ''),
    );

    const timer = setTimeout(() => {
        retryTimers.delete(id);
        void checkMonitor(id, { attempt });
    }, delayMs);

    retryTimers.set(id, timer);
}

function formatBalance(value) {
    if (!Number.isFinite(value)) return '0';
    if (value >= 1) return value.toFixed(4);
    return value.toPrecision(4);
}

async function checkMonitor(id, options = {}) {
    const { attempt = 0 } = options;

    if (inFlight.has(id)) return;
    inFlight.add(id);

    let monitor;
    try {
        // Yield :55–:00 so snapshot-watch can use the shared Etherscan key
        await waitOutSnapshotQuietWindow('BalanceGuard');

        monitor = await db.getMonitorById(id);
        if (!monitor || !monitor.enabled) return;

        const threshold = parseFloat(monitor.threshold);
        const label = monitor.label;
        const symbol = monitor.symbol;
        const network = monitor.network;

        const balance = await fetchBalance(monitor);
        clearRetryTimer(id);

        const formatted = formatBalance(balance);

        console.log(
            `[BalanceGuard] #${id} ${label} (${network}/${symbol}): ${formatted} (threshold: ${threshold})`,
        );

        if (balance < threshold) {
            const warningMessage = buildLowBalanceAlert({
                network,
                label,
                symbol,
                formattedBalance: formatted,
                threshold,
                address: monitor.address,
            });

            console.log(`[BalanceGuard] #${id} ${label} — sending low-balance alert`);
            await sendMessageToTelegram(warningMessage);
            await sendMattermostNotification(warningMessage);
        } else {
            console.log(`[BalanceGuard] #${id} ${label} — balance OK (above threshold)`);
        }
    } catch (error) {
        const label = monitor?.label ?? `#${id}`;
        const status = error.response?.status;
        const apiMsg = error.response?.data?.message;
        const detail = [status ? `HTTP ${status}` : null, apiMsg, error.message]
            .filter(Boolean)
            .join(' — ');
        console.error(`[BalanceGuard] Monitor #${id} (${label}) failed: ${detail}`);

        if (monitor?.enabled) {
            const rateLimited = isRateLimitError(error);
            // On 429, one long wait is enough — stacking 30s retries worsens the ban.
            if (rateLimited && attempt >= 1) {
                console.warn(
                    `[BalanceGuard] Monitor #${id} — rate limited again; skipping further retries this cycle`,
                );
            } else {
                scheduleErrorRetry(id, attempt + 1, { rateLimited });
            }
        }
    } finally {
        inFlight.delete(id);
    }
}

function scheduleMonitor(monitor) {
    const pollMs = Math.max(MIN_POLL_MS, monitor.poll_interval_ms || DEFAULT_POLL_MS);

    if (timers.has(monitor.id)) {
        clearInterval(timers.get(monitor.id));
    }
    clearRetryTimer(monitor.id);

    void checkMonitor(monitor.id);
    timers.set(
        monitor.id,
        setInterval(() => {
            void checkMonitor(monitor.id);
        }, pollMs),
    );
}

async function reconcileMonitors() {
    try {
        const monitors = await db.getEnabledMonitors();
        const activeIds = new Set(monitors.map((m) => m.id));

        for (const [id, timer] of timers) {
            if (!activeIds.has(id)) {
                clearInterval(timer);
                timers.delete(id);
                clearRetryTimer(id);
                console.log(`[BalanceGuard] Stopped monitor #${id}`);
            }
        }

        for (const monitor of monitors) {
            if (!timers.has(monitor.id)) {
                scheduleMonitor(monitor);
                console.log(
                    `[BalanceGuard] Started monitor #${monitor.id} ${monitor.label} (${monitor.network}/${monitor.symbol})`,
                );
            }
        }
    } catch (error) {
        console.error('[BalanceGuard] Failed to reconcile monitors:', error.message);
    }
}

export function startMonitorEngine() {
    console.log('[BalanceGuard] Starting custom monitor engine...');
    console.log(
        '[BalanceGuard] Tip: only one BalanceGuard process should run (check `docker ps | grep balanceguard`)',
    );
    const quiet = getSnapshotQuietWindowConfig();
    if (quiet.enabled) {
        console.log(
            `[BalanceGuard] Snapshot quiet window ON: **:${String(quiet.startMinute).padStart(2, '0')}–**:00 ${quiet.timeZone}`,
        );
    }
    void reconcileMonitors();
    setInterval(() => {
        void reconcileMonitors();
    }, SYNC_MS);
}
