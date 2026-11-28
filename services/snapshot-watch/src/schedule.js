/**
 * Schedule:
 * - Hourly **report** run at :MM (default :55 Asia/Tehran) — used for prev/current diffs
 * - Optional **short** runs every N minutes (default 10) — denser points for charts
 */

const DEFAULT_TZ = 'Asia/Tehran';
/** :55 → finish by :00 with a ≤2 min run budget (hourly report needs fresh snapshot). */
const DEFAULT_MINUTE = 55;
const DEFAULT_SHORT_INTERVAL_MIN = 10;

function parseScheduleMinute() {
  const raw = process.env.SNAPSHOT_WATCH_SCHEDULE_MINUTE?.trim();
  if (raw === '' || raw === undefined) return DEFAULT_MINUTE;
  const n = parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 0 || n > 59) return DEFAULT_MINUTE;
  return n;
}

function parseShortIntervalMin() {
  const raw = process.env.SNAPSHOT_WATCH_SHORT_INTERVAL_MIN?.trim();
  if (raw === '0' || raw === 'false' || raw === 'off') return 0;
  if (raw === '' || raw === undefined) return DEFAULT_SHORT_INTERVAL_MIN;
  const n = parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 0) return DEFAULT_SHORT_INTERVAL_MIN;
  return n;
}

export function getScheduleConfig() {
  const timeZone = process.env.SNAPSHOT_WATCH_TZ?.trim() || process.env.TZ?.trim() || DEFAULT_TZ;
  const scheduleMinute = parseScheduleMinute();
  const shortIntervalMin = parseShortIntervalMin();
  return {
    timeZone,
    scheduleMinute,
    shortIntervalMin,
    /** Human label e.g. "**:55 Asia/Tehran + every 10m" */
    label:
      shortIntervalMin > 0
        ? `**:${String(scheduleMinute).padStart(2, '0')} ${timeZone} + every ${shortIntervalMin}m`
        : `**:${String(scheduleMinute).padStart(2, '0')} ${timeZone}`,
  };
}

function tehranWallParts(date, timeZone) {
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

/**
 * Milliseconds from `from` until the next wall-clock slot (target minute, second 0).
 */
export function msUntilNextScheduledRun(from = new Date(), config = getScheduleConfig()) {
  const { timeZone, scheduleMinute } = config;
  const start = from.getTime();
  const maxMs = 2 * 3600 * 1000;
  for (let offset = 1000; offset <= maxMs; offset += 1000) {
    const d = new Date(start + offset);
    const p = tehranWallParts(d, timeZone);
    if (p.minute === scheduleMinute && p.second === 0) {
      return offset;
    }
  }
  return 3600_000;
}

export function formatNextRunAt(from = new Date(), config = getScheduleConfig()) {
  const ms = msUntilNextScheduledRun(from, config);
  const at = new Date(from.getTime() + ms);
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: config.timeZone,
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(at);
}

/**
 * @param {(reason: 'scheduled') => void | Promise<void>} onRun
 * @returns {() => void} cancel
 */
export function startHourlySchedule(onRun) {
  const config = getScheduleConfig();
  /** @type {ReturnType<typeof setTimeout> | null} */
  let timer = null;

  function arm(from = new Date()) {
    const delay = msUntilNextScheduledRun(from, config);
    const nextLabel = formatNextRunAt(from, config);
    console.log(
      `[snapshot-watch] next REPORT run at ${nextLabel} (${config.label}, in ${Math.round(delay / 1000)}s)`,
    );
    timer = setTimeout(async () => {
      try {
        await onRun('scheduled');
      } finally {
        arm(new Date());
      }
    }, delay);
  }

  arm(new Date());

  return () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
}

/**
 * Fire short (chart) runs on a fixed interval. Skips ticks that land on the
 * report minute so we don't double-run at :55.
 *
 * @param {(reason: 'short') => void | Promise<void>} onRun
 * @returns {() => void} cancel
 */
export function startShortIntervalSchedule(onRun) {
  const config = getScheduleConfig();
  if (!config.shortIntervalMin || config.shortIntervalMin <= 0) {
    console.log('[snapshot-watch] short interval disabled');
    return () => {};
  }

  const intervalMs = config.shortIntervalMin * 60 * 1000;
  console.log(
    `[snapshot-watch] SHORT chart samples every ${config.shortIntervalMin} min (${config.timeZone})`,
  );

  /**
   * Don't start a short run that would overlap the hourly report.
   * Short budget defaults to 10 min — a :45 short previously ran through :55 and
   * blocked the report via the shared `running` mutex (seen as a missing cycle).
   */
  const shortBudgetMin = Math.max(
    config.shortIntervalMin,
    Math.ceil(
      (parseInt(process.env.SNAPSHOT_WATCH_SHORT_MAX_RUN_MS || '600000', 10) || 600_000) /
        60_000,
    ),
  );
  const reportBlackoutMin = Math.min(55, shortBudgetMin + 1);

  function tooCloseToReport() {
    const p = tehranWallParts(new Date(), config.timeZone);
    const minsToReport = (config.scheduleMinute - p.minute + 60) % 60;
    return minsToReport === 0 || minsToReport <= reportBlackoutMin;
  }

  const timer = setInterval(() => {
    if (tooCloseToReport()) {
      console.log('[snapshot-watch] skip short tick — near hourly report slot');
      return;
    }
    void Promise.resolve(onRun('short')).catch((err) => {
      console.error('[snapshot-watch] short schedule error:', err?.message || err);
    });
  }, intervalMs);

  return () => {
    clearInterval(timer);
  };
}
