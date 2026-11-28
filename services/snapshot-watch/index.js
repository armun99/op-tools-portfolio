import './src/bootstrap/loadEnv.js';

import express from 'express';
import { initEtherscanQueue } from '@op-tools/etherscan-queue';
import { ensureSchema, getPool, runsTable, tryAddNetAddrUnique } from './src/db.js';
import {
  SNAPSHOT_ASSETS,
  TRANSACTELLER_NETWORKS,
  supportedPairsMeta,
} from './src/networks.js';
import {
  consolidateWatchlistAddresses,
  createAddress,
  deleteAddress,
  getAssetTotals,
  getBalanceHistory,
  getLatestDiff,
  listAddresses,
  listRuns,
  updateAddress,
} from './src/store.js';
import {
  getScheduleConfig,
  startHourlySchedule,
  startShortIntervalSchedule,
} from './src/schedule.js';
import { runSnapshotOnce } from './src/worker.js';

const PORT = Number(process.env.SNAPSHOT_WATCH_PORT || 3106);
const API_KEY = process.env.SNAPSHOT_WATCH_API_KEY?.trim();
const SCHEDULE = getScheduleConfig();

if (!API_KEY) {
  console.error('[snapshot-watch] SNAPSHOT_WATCH_API_KEY is required');
  process.exit(1);
}

const app = express();
app.use(express.json({ limit: '1mb' }));

let running = false;

function requireApiKey(req, res, next) {
  const key = req.get('X-API-Key');
  if (!key || key !== API_KEY) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'snapshot-watch',
    assets: SNAPSHOT_ASSETS,
  });
});

app.get('/api/snapshot-watch/meta', requireApiKey, (_req, res) => {
  res.json({
    success: true,
    networks: TRANSACTELLER_NETWORKS,
    // Fetch sentinels / balance kinds — not a watch-list filter (identity is network+address).
    assets: SNAPSHOT_ASSETS,
    pairs: supportedPairsMeta(),
    watchIdentity: 'network+address',
    schedule: SCHEDULE,
    running,
  });
});

app.get('/api/snapshot-watch/addresses', requireApiKey, async (req, res) => {
  try {
    const rows = await listAddresses({
      enabledOnly: req.query.enabledOnly === '1' || req.query.enabledOnly === 'true',
    });
    return res.json({ success: true, rows });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

app.post('/api/snapshot-watch/addresses', requireApiKey, async (req, res) => {
  try {
    const row = await createAddress(req.body || {});
    return res.json({ success: true, row });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

app.patch('/api/snapshot-watch/addresses/:id', requireApiKey, async (req, res) => {
  try {
    const row = await updateAddress(Number(req.params.id), req.body || {});
    return res.json({ success: true, row });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

app.delete('/api/snapshot-watch/addresses/:id', requireApiKey, async (req, res) => {
  try {
    await deleteAddress(Number(req.params.id));
    return res.json({ success: true });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

app.get('/api/snapshot-watch/diff', requireApiKey, async (req, res) => {
  try {
    const currentRunId = req.query.currentRunId
      ? Number(req.query.currentRunId)
      : null;
    const previousRunId = req.query.previousRunId
      ? Number(req.query.previousRunId)
      : null;
    const data = await getLatestDiff({
      changesOnly: req.query.changesOnly === '1' || req.query.changesOnly === 'true',
      currentRunId: Number.isFinite(currentRunId) ? currentRunId : null,
      previousRunId: Number.isFinite(previousRunId) ? previousRunId : null,
    });
    return res.json(data);
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

app.get('/api/snapshot-watch/runs', requireApiKey, async (req, res) => {
  try {
    const rows = await listRuns({
      limit: req.query.limit ? Number(req.query.limit) : 20,
      status: req.query.status ? String(req.query.status) : undefined,
      // Cycle picker defaults to report runs so short samples don't clutter diffs
      kind: req.query.kind ? String(req.query.kind) : 'report',
    });
    return res.json({ success: true, rows });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

app.get('/api/snapshot-watch/history', requireApiKey, async (req, res) => {
  try {
    const data = await getBalanceHistory({
      hours: req.query.hours ? Number(req.query.hours) : 24,
      addressId: req.query.addressId ? Number(req.query.addressId) : null,
    });
    return res.json(data);
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

app.get('/api/snapshot-watch/totals', requireApiKey, async (req, res) => {
  try {
    const runId = req.query.runId ? Number(req.query.runId) : null;
    const data = await getAssetTotals({
      runId: Number.isFinite(runId) ? runId : null,
    });
    return res.json(data);
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

app.post('/api/snapshot-watch/run', requireApiKey, async (req, res) => {
  // Default: start in background and return immediately (avoids nginx/CF 504).
  // Pass ?wait=1 to block until the run finishes (local/debug only).
  const wait = req.query.wait === '1' || req.query.wait === 'true';
  const kind = req.query.kind === 'short' ? 'short' : 'manual';

  if (running) {
    return res.status(409).json({
      success: false,
      started: false,
      running: true,
      error: 'A snapshot run is already in progress',
    });
  }

  try {
    const [active] = await getPool().query(
      `SELECT id, started_at FROM \`${runsTable()}\`
       WHERE status = 'running' ORDER BY id DESC LIMIT 1`,
    );
    if (active.length) {
      const ageMs = Date.now() - new Date(active[0].started_at).getTime();
      if (!Number.isFinite(ageMs) || ageMs <= 12 * 60 * 1000) {
        return res.status(409).json({
          success: false,
          started: false,
          running: true,
          error: `Snapshot run #${active[0].id} is already in progress`,
        });
      }
    }
  } catch {
    /* worker will re-check */
  }

  if (wait) {
    running = true;
    try {
      const result = await runSnapshotOnce({ kind });
      return res.json({ success: true, started: true, wait: true, run: result });
    } catch (err) {
      console.error('[snapshot-watch] run error:', err.message);
      return res.status(500).json({ success: false, error: err.message });
    } finally {
      running = false;
    }
  }

  running = true;
  void (async () => {
    try {
      await runSnapshotOnce({ kind });
    } catch (err) {
      console.error('[snapshot-watch] background run failed:', err.message);
    } finally {
      running = false;
    }
  })();

  return res.json({
    success: true,
    started: true,
    wait: false,
    running: true,
    message: 'Snapshot started in background — poll /runs or /diff for results',
  });
});

/** @type {ReturnType<typeof setTimeout> | null} */
let reportRetryTimer = null;

async function tick(kind = 'report', opts = {}) {
  const { retry = false } = opts;
  if (running) {
    console.warn(`[snapshot-watch] previous run still in progress — skip ${kind}`);
    // Hourly report is the source of truth for diffs — retry briefly instead of
    // burning the whole hour when a short/chart sample overruns or sticks.
    if (kind === 'report' && !retry) {
      if (reportRetryTimer) clearTimeout(reportRetryTimer);
      let attempts = 0;
      const maxAttempts = 12; // ~6 min of 30s retries
      const armRetry = () => {
        reportRetryTimer = setTimeout(async () => {
          attempts += 1;
          if (!running) {
            reportRetryTimer = null;
            console.log(
              `[snapshot-watch] report retry after busy short (attempt ${attempts})`,
            );
            await tick('report', { retry: true });
            return;
          }
          if (attempts >= maxAttempts) {
            reportRetryTimer = null;
            console.warn(
              '[snapshot-watch] report retry gave up — still busy after ~6 min',
            );
            return;
          }
          armRetry();
        }, 30_000);
      };
      armRetry();
    }
    return;
  }
  if (kind === 'report' && reportRetryTimer) {
    clearTimeout(reportRetryTimer);
    reportRetryTimer = null;
  }
  running = true;
  try {
    await runSnapshotOnce({ kind });
  } catch (err) {
    console.error(`[snapshot-watch] ${kind} run failed:`, err.message);
  } finally {
    running = false;
  }
}

await ensureSchema();
await consolidateWatchlistAddresses().catch((err) => {
  console.warn('[snapshot-watch] watchlist consolidate:', err.message);
});
await tryAddNetAddrUnique();
await initEtherscanQueue();

app.listen(PORT, () => {
  console.log(`[snapshot-watch] listening on http://127.0.0.1:${PORT}`);
  console.log(
    `[snapshot-watch] schedule ${SCHEDULE.label} (watch: all Transacteller addresses; EVM known tokens + native UTXO/ADA/XRP/SONIC/…)`,
  );
  startHourlySchedule(() => tick('report'));
  startShortIntervalSchedule(() => tick('short'));
});
