/**
 * Cross-process Etherscan v2 queue.
 *
 * All OP Tools apps share ETH_SCAN_API_KEY. Etherscan caps that key
 * (~30 calls/sec). This module serializes calls via MySQL GET_LOCK so
 * Transacteller + Snapshot Watch + BalanceGuard stay under the cap.
 *
 * Env:
 *   ETHERSCAN_MIN_GAP_MS  — min spacing between ANY app's calls (default 200 ≈ 5/sec)
 *   ETHERSCAN_QUEUE_TABLE — throttle table name (default etherscan_api_queue)
 *   DB_*                  — same MySQL as the rest of the stack
 *
 * Priority:
 *   waitForEtherscanSlot({ priority: 'high', owner: 'monitor' })  — Transacteller
 *   waitForEtherscanSlot({ owner: 'snapshot' }) — Snapshot Watch
 *
 * Snapshot runs call runWithEtherscanExclusive('snapshot') so monitors wait
 * instead of sharing the key and hitting 30/sec.
 */

import mysql from 'mysql2/promise';

const LOCK_NAME = 'op_tools_etherscan_v2';
const EXCLUSIVE_LOCK_NAME = 'op_tools_etherscan_exclusive';
const DEFAULT_GAP_MS = 200;
const DEFAULT_TABLE = 'etherscan_api_queue';
const PENALTY_MS = 3000;
const HIGH_LEASE_MS = 3000;
const EXCLUSIVE_LEASE_MS = 30000;

/** @type {import('mysql2/promise').Pool | null} */
let pool = null;
let tableName = DEFAULT_TABLE;
let ready = false;
let lastLocalMs = 0;
/** @type {Promise<void>} */
let localQ = Promise.resolve();
/** @type {Promise<{ mode: string, gapMs?: number }> | null} */
let initPromise = null;
/** @type {import('mysql2/promise').PoolConnection | null} */
let exclusiveConn = null;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function etherscanMinGapMs() {
  const n = parseInt(process.env.ETHERSCAN_MIN_GAP_MS || String(DEFAULT_GAP_MS), 10);
  if (!Number.isFinite(n) || n < 50) return DEFAULT_GAP_MS;
  return Math.min(n, 5000);
}

function table() {
  return process.env.ETHERSCAN_QUEUE_TABLE?.trim() || tableName;
}

export function isEtherscanRequest(config = {}) {
  const url = `${config.baseURL || ''} ${config.url || ''}`;
  return /etherscan\.io/i.test(url);
}

export function normalizeEtherscanPriority(value) {
  return value === 'high' ? 'high' : 'low';
}

export function normalizeEtherscanOwner(value) {
  return value === 'snapshot' ? 'snapshot' : 'monitor';
}

export function isSnapshotExclusiveEnabled() {
  const raw = (process.env.ETHERSCAN_SNAPSHOT_EXCLUSIVE ?? '1').trim().toLowerCase();
  return !(raw === '0' || raw === 'false' || raw === 'off' || raw === 'no');
}

export function looksRateLimited(data, extra = '') {
  const result = data?.result;
  if (result != null && /^\d+$/.test(String(result).trim())) return false;
  const msg = `${data?.message || ''} ${result || ''} ${data?.error || ''} ${extra}`;
  if (!String(msg).trim()) return false;
  return /max calls|rate.?limit|too many requests|\b429\b/i.test(msg);
}

async function waitLocal() {
  const gap = etherscanMinGapMs();
  const run = localQ.then(async () => {
    const wait = Math.max(0, gap - (Date.now() - lastLocalMs));
    if (wait > 0) await sleep(wait);
    lastLocalMs = Date.now();
  });
  localQ = run.then(
    () => undefined,
    () => undefined,
  );
  await run;
}

async function doInit(opts = {}) {
  tableName = table();
  if (opts.pool) {
    pool = opts.pool;
  } else {
    const host = process.env.DB_HOST?.trim();
    const user = process.env.DB_USER?.trim();
    const database = process.env.DB_NAME?.trim();
    if (!host || !user || !database) {
      console.warn(
        '[etherscan-queue] DB_* missing — using in-process spacing only (not shared across apps)',
      );
      ready = true;
      return { mode: 'local' };
    }
    pool = mysql.createPool({
      host,
      user,
      password: process.env.DB_PASSWORD || '',
      database,
      port: parseInt(process.env.DB_PORT || '3306', 10) || 3306,
      waitForConnections: true,
      connectionLimit: 6,
      enableKeepAlive: true,
      keepAliveInitialDelay: 10000,
    });
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS \`${tableName}\` (
      id TINYINT NOT NULL PRIMARY KEY,
      last_request_ms BIGINT NOT NULL DEFAULT 0,
      high_until_ms BIGINT NOT NULL DEFAULT 0,
      exclusive_until_ms BIGINT NOT NULL DEFAULT 0,
      exclusive_owner VARCHAR(32) NOT NULL DEFAULT '',
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB
  `);
  await pool.query(
    `INSERT IGNORE INTO \`${tableName}\` (id, last_request_ms, high_until_ms) VALUES (1, 0, 0)`,
  );
  await ensureColumn('high_until_ms', 'BIGINT NOT NULL DEFAULT 0');
  await ensureColumn('exclusive_until_ms', 'BIGINT NOT NULL DEFAULT 0');
  await ensureColumn('exclusive_owner', "VARCHAR(32) NOT NULL DEFAULT ''");
  ready = true;
  const gapMs = etherscanMinGapMs();
  console.log(
    `[etherscan-queue] shared slot queue ready (min gap ${gapMs}ms ≈ ${Math.round(1000 / gapMs)}/sec)`,
  );
  return { mode: 'shared', gapMs };
}

async function ensureColumn(name, sqlType) {
  const [cols] = await pool.query(
    `SHOW COLUMNS FROM \`${tableName}\` LIKE ?`,
    [name],
  );
  if (!cols?.length) {
    await pool.query(`ALTER TABLE \`${tableName}\` ADD COLUMN \`${name}\` ${sqlType}`);
  }
}

/**
 * @param {{ pool?: import('mysql2/promise').Pool, force?: boolean }} [opts]
 */
export function initEtherscanQueue(opts = {}) {
  if (initPromise && !opts.force && !opts.pool) return initPromise;
  initPromise = doInit(opts).catch((err) => {
    initPromise = null;
    pool = null;
    ready = false;
    console.warn(
      '[etherscan-queue] init failed — in-process spacing only:',
      err instanceof Error ? err.message : err,
    );
    return { mode: 'local' };
  });
  return initPromise;
}

/**
 * Wait until this process may send the next Etherscan call.
 * Uses MySQL GET_LOCK so every app on this DB shares one timeline.
 *
 * @param {{ priority?: 'high' | 'low', owner?: 'monitor' | 'snapshot' }} [opts]
 */
export async function waitForEtherscanSlot(opts = {}) {
  const priority = normalizeEtherscanPriority(opts.priority);
  const owner = normalizeEtherscanOwner(opts.owner);
  if (initPromise) {
    try {
      await initPromise;
    } catch {
      /* fall through to local */
    }
  }
  if (pool && ready) {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      try {
        await waitForExclusive(owner);
        await waitShared(priority);
        lastLocalMs = Date.now();
        return;
      } catch (err) {
        console.warn(
          '[etherscan-queue] shared slot failed, retrying:',
          err instanceof Error ? err.message : err,
        );
        await sleep(400);
      }
    }
  }
  await waitLocal();
}

export async function beginEtherscanExclusive(owner = 'snapshot') {
  if (!isSnapshotExclusiveEnabled()) return;
  if (initPromise) await initPromise.catch(() => {});
  if (!pool || !ready) {
    console.warn('[etherscan-queue] exclusive skipped — queue is not in shared/DB mode');
    return;
  }
  const role = normalizeEtherscanOwner(owner);
  if (!exclusiveConn) {
    exclusiveConn = await pool.getConnection();
    const [lockRows] = await exclusiveConn.query(
      'SELECT GET_LOCK(?, 5) AS ok',
      [EXCLUSIVE_LOCK_NAME],
    );
    if (Number(lockRows?.[0]?.ok) !== 1) {
      exclusiveConn.release();
      exclusiveConn = null;
      console.warn('[etherscan-queue] could not GET_LOCK exclusive — using table lease only');
    }
  }
  await pool.query(
    `UPDATE \`${table()}\`
     SET exclusive_until_ms = ?, exclusive_owner = ?
     WHERE id = 1`,
    [Date.now() + EXCLUSIVE_LEASE_MS, role],
  );
  console.log(`[etherscan-queue] exclusive ON for ${role} — monitors will wait`);
}

export async function refreshEtherscanExclusive(owner = 'snapshot') {
  if (!isSnapshotExclusiveEnabled() || !pool || !ready) return;
  const role = normalizeEtherscanOwner(owner);
  await pool.query(
    `UPDATE \`${table()}\`
     SET exclusive_until_ms = ?, exclusive_owner = ?
     WHERE id = 1`,
    [Date.now() + EXCLUSIVE_LEASE_MS, role],
  );
}

export async function endEtherscanExclusive(owner = 'snapshot') {
  if (!pool || !ready) return;
  const role = normalizeEtherscanOwner(owner);
  try {
    await pool.query(
      `UPDATE \`${table()}\`
       SET exclusive_until_ms = 0, exclusive_owner = ''
       WHERE id = 1 AND exclusive_owner = ?`,
      [role],
    );
  } catch {
    /* ignore */
  }
  if (exclusiveConn) {
    try {
      await exclusiveConn.query('SELECT RELEASE_LOCK(?)', [EXCLUSIVE_LOCK_NAME]);
    } catch {
      /* ignore */
    }
    exclusiveConn.release();
    exclusiveConn = null;
  }
  console.log(`[etherscan-queue] exclusive OFF for ${role} — monitors resume`);
}

/**
 * Hold the Etherscan key for one snapshot run so Transacteller/BalanceGuard wait.
 */
export async function runWithEtherscanExclusive(owner, fn) {
  await beginEtherscanExclusive(owner);
  const beat = setInterval(() => {
    void refreshEtherscanExclusive(owner).catch(() => {});
  }, 2500);
  if (typeof beat.unref === 'function') beat.unref();
  try {
    return await fn();
  } finally {
    clearInterval(beat);
    await endEtherscanExclusive(owner).catch(() => {});
  }
}

async function waitForExclusive(owner) {
  if (!isSnapshotExclusiveEnabled() || !pool || !ready) return;
  if (owner === 'snapshot') return;
  let logged = false;
  for (;;) {
    const conn = await pool.getConnection();
    let lockHeld = false;
    try {
      const [lockRows] = await conn.query(
        'SELECT GET_LOCK(?, 1) AS ok',
        [EXCLUSIVE_LOCK_NAME],
      );
      lockHeld = Number(lockRows?.[0]?.ok) === 1;
      if (lockHeld) {
        await conn.query('SELECT RELEASE_LOCK(?)', [EXCLUSIVE_LOCK_NAME]);
        lockHeld = false;
        const [rows] = await conn.query(
          `SELECT exclusive_until_ms, exclusive_owner FROM \`${table()}\` WHERE id = 1`,
        );
        const until = Number(rows?.[0]?.exclusive_until_ms || 0);
        const heldBy = String(rows?.[0]?.exclusive_owner || '');
        if (!heldBy || heldBy === owner || until <= Date.now()) return;
      }
    } finally {
      if (lockHeld) {
        try {
          await conn.query('SELECT RELEASE_LOCK(?)', [EXCLUSIVE_LOCK_NAME]);
        } catch {
          /* ignore */
        }
      }
      conn.release();
    }
    if (!logged) {
      console.log(
        '[etherscan-queue] waiting for snapshot exclusive — Etherscan paused until snapshot finishes',
      );
      logged = true;
    }
    await sleep(500);
  }
}

/**
 * After a 429 / "max calls" response, push the shared clock forward so
 * every app cools down together.
 */
export async function penalizeEtherscanQueue(extraMs = PENALTY_MS) {
  const extra = Math.max(0, extraMs);
  lastLocalMs = Date.now() + extra;
  if (!pool || !ready) return;
  try {
    await pool.query(
      `UPDATE \`${table()}\`
       SET last_request_ms = GREATEST(last_request_ms, ?)
       WHERE id = 1`,
      [Date.now() + extra],
    );
  } catch {
    /* ignore */
  }
}

async function waitShared(priority = 'low') {
  const gap = etherscanMinGapMs();
  const conn = await pool.getConnection();
  try {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      if (priority === 'high') {
        await conn.query(
          `UPDATE \`${table()}\` SET high_until_ms = ? WHERE id = 1`,
          [Date.now() + HIGH_LEASE_MS],
        );
      } else {
        const [busy] = await conn.query(
          `SELECT high_until_ms FROM \`${table()}\` WHERE id = 1`,
        );
        const until = Number(busy?.[0]?.high_until_ms || 0);
        const remain = until - Date.now();
        if (remain > 0) {
          await sleep(Math.min(remain, 150));
          continue;
        }
      }

      const [lockRows] = await conn.query('SELECT GET_LOCK(?, 2) AS ok', [LOCK_NAME]);
      const ok = Number(lockRows?.[0]?.ok);
      if (ok !== 1) continue;
      try {
        if (priority !== 'high') {
          const [busy] = await conn.query(
            `SELECT high_until_ms FROM \`${table()}\` WHERE id = 1`,
          );
          const until = Number(busy?.[0]?.high_until_ms || 0);
          if (Date.now() < until) {
            continue;
          }
        }
        const [rows] = await conn.query(
          `SELECT last_request_ms FROM \`${table()}\` WHERE id = 1`,
        );
        const last = Number(rows?.[0]?.last_request_ms || 0);
        const wait = Math.max(0, gap - (Date.now() - last));
        if (wait > 0) await sleep(wait);
        await conn.query(
          `UPDATE \`${table()}\` SET last_request_ms = ? WHERE id = 1`,
          [Date.now()],
        );
      } finally {
        await conn.query('SELECT RELEASE_LOCK(?)', [LOCK_NAME]);
      }
      return;
    }
    throw new Error('could not acquire Etherscan slot lock');
  } finally {
    conn.release();
  }
}

/**
 * fetch() wrapper for Snapshot Watch (and any non-axios caller).
 */
export async function queuedFetch(url, init, opts = {}) {
  const href = typeof url === 'string' ? url : url?.href || String(url);
  const isScan = /etherscan\.io/i.test(href);
  if (isScan) {
    await waitForEtherscanSlot({
      priority: opts.priority,
      owner: opts.owner,
    });
  }
  const res = await fetch(url, init);
  if (isScan && res.status === 429) {
    await penalizeEtherscanQueue(PENALTY_MS);
  }
  return res;
}

function attachAxiosEtherscanInterceptors(instance, resolvePriority, resolveOwner) {
  if (!instance?.interceptors?.request || instance.__opToolsEtherscanQueue) return;
  instance.interceptors.request.use(async (config) => {
    const merged = `${instance.defaults?.baseURL || ''} ${config?.baseURL || ''} ${config?.url || ''}`;
    if (/etherscan\.io/i.test(merged)) {
      await waitForEtherscanSlot({
        priority: resolvePriority(),
        owner: resolveOwner(),
      });
    }
    return config;
  });
  instance.interceptors.response.use(
    async (res) => {
      const merged = `${res?.config?.baseURL || ''} ${res?.config?.url || ''}`;
      if (
        /etherscan\.io/i.test(merged) &&
        (res?.status === 429 || looksRateLimited(res?.data))
      ) {
        await penalizeEtherscanQueue(PENALTY_MS);
      }
      return res;
    },
    async (err) => {
      const cfg = err?.config || {};
      const merged = `${cfg.baseURL || ''} ${cfg.url || ''}`;
      if (
        /etherscan\.io/i.test(merged) &&
        (err?.response?.status === 429 ||
          looksRateLimited(err?.response?.data, err?.message || ''))
      ) {
        await penalizeEtherscanQueue(PENALTY_MS);
      }
      throw err;
    },
  );
  instance.__opToolsEtherscanQueue = true;
}

/**
 * Patch the default axios instance AND axios.create() so every Etherscan
 * request waits for a shared slot first.
 *
 * Axios copies `request` onto the instance at import time, so patching
 * Axios.prototype.request does not wrap axios.get() — interceptors do.
 */
export function installAxiosEtherscanQueue(axios, opts = {}) {
  if (!axios?.interceptors?.request) {
    throw new Error('installAxiosEtherscanQueue: expected axios instance');
  }
  if (axios.__opToolsEtherscanQueue) return;
  const resolvePriority = () => {
    if (typeof opts.getPriority === 'function') {
      return normalizeEtherscanPriority(opts.getPriority());
    }
    return normalizeEtherscanPriority(opts.priority);
  };
  const resolveOwner = () => {
    if (typeof opts.getOwner === 'function') return normalizeEtherscanOwner(opts.getOwner());
    return normalizeEtherscanOwner(opts.owner);
  };
  attachAxiosEtherscanInterceptors(axios, resolvePriority, resolveOwner);
  const origCreate = typeof axios.create === 'function' ? axios.create.bind(axios) : null;
  if (origCreate) {
    axios.create = function patchedEtherscanCreate(...args) {
      const instance = origCreate(...args);
      attachAxiosEtherscanInterceptors(instance, resolvePriority, resolveOwner);
      return instance;
    };
  }
  console.log('[etherscan-queue] axios interceptor armed');
}
