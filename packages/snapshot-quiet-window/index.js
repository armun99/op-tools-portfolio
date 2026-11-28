/**
 * Quiet window for snapshot-watch hourly report (:55 → :00 wall clock).
 * BalanceGuard still pauses. Transacteller keeps polling (10 min SLA) and
 * only yields the shared Etherscan queue so the hourly snapshot can finish.
 */

const DEFAULT_TZ = 'Asia/Tehran';
const DEFAULT_START_MINUTE = 55;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseStartMinute() {
  const raw = process.env.SNAPSHOT_QUIET_START_MINUTE?.trim();
  if (raw === '' || raw === undefined) return DEFAULT_START_MINUTE;
  const n = parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 0 || n > 59) return DEFAULT_START_MINUTE;
  return n;
}

export function isSnapshotQuietWindowEnabled() {
  const raw = (process.env.SNAPSHOT_QUIET_WINDOW ?? '1').trim().toLowerCase();
  return !(raw === '0' || raw === 'false' || raw === 'off' || raw === 'no');
}

export function getSnapshotQuietWindowConfig() {
  return {
    enabled: isSnapshotQuietWindowEnabled(),
    timeZone:
      process.env.SNAPSHOT_QUIET_TZ?.trim() ||
      process.env.SNAPSHOT_WATCH_TZ?.trim() ||
      process.env.TZ?.trim() ||
      DEFAULT_TZ,
    startMinute: parseStartMinute(),
  };
}

function wallParts(date, timeZone) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hour12: false,
  });
  const parts = fmt.formatToParts(date);
  /** @type {Record<string, number>} */
  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = Number(p.value);
  }
  if (map.hour === 24) map.hour = 0;
  return map;
}

/** True during [startMinute, 60) in the configured timezone (default :55–:00 Tehran). */
export function isInSnapshotQuietWindow(now = new Date()) {
  const { enabled, timeZone, startMinute } = getSnapshotQuietWindowConfig();
  if (!enabled) return false;
  const p = wallParts(now, timeZone);
  return p.minute >= startMinute;
}

/**
 * Milliseconds until the quiet window ends (next :00:00 in TZ).
 * Returns 0 if not currently in the window.
 */
export function msUntilSnapshotQuietWindowEnds(now = new Date()) {
  if (!isInSnapshotQuietWindow(now)) return 0;
  const { timeZone } = getSnapshotQuietWindowConfig();
  const start = now.getTime();
  // Scan second-by-second up to 8 minutes (covers :55–:00)
  for (let offset = 250; offset <= 8 * 60 * 1000; offset += 250) {
    const d = new Date(start + offset);
    const p = wallParts(d, timeZone);
    if (p.minute === 0 && p.second === 0) {
      return offset;
    }
  }
  // Fallback: rough estimate from current minute/second
  const p = wallParts(now, timeZone);
  return Math.max(1000, (60 - p.minute) * 60_000 - p.second * 1000);
}

/**
 * Who should win the shared Etherscan slot queue right now.
 * Snapshot is high only during the hourly report window; Transacteller is
 * high the rest of the hour so monitors stay on a ≤10 min cadence.
 *
 * @param {'monitor' | 'snapshot'} role
 * @returns {'high' | 'low'}
 */
export function etherscanQueuePriority(role) {
  const quiet = isInSnapshotQuietWindow();
  if (role === 'snapshot') return quiet ? 'high' : 'low';
  return quiet ? 'low' : 'high';
}

/**
 * Block until outside the quiet window. Logs once per wait.
 * @param {string} [label]
 */
export async function waitOutSnapshotQuietWindow(label = 'worker') {
  if (!isInSnapshotQuietWindow()) return;
  let logged = false;
  while (isInSnapshotQuietWindow()) {
    const ms = msUntilSnapshotQuietWindowEnds();
    if (!logged) {
      const { timeZone, startMinute } = getSnapshotQuietWindowConfig();
      console.log(
        `[${label}] Pausing for snapshot-watch quiet window ` +
          `**:${String(startMinute).padStart(2, '0')}–**:00 ${timeZone} ` +
          `(~${Math.ceil(ms / 1000)}s)`,
      );
      logged = true;
    }
    await sleep(Math.min(Math.max(ms, 200), 10_000));
  }
}
