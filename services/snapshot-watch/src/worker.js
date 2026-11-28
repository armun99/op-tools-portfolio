import {
  penalizeEtherscanQueue,
  runWithEtherscanExclusive,
} from '@op-tools/etherscan-queue';
import { decryptAddress } from '@op-tools/shared-crypto';
import {
  addressesTable,
  balancesTable,
  ensureSchema,
  getPool,
  runsTable,
} from './db.js';
import {
  fetchAssetBalance,
  fetchEvmTokenHoldings,
  randomRetryDelayMs,
  bumpEvmCooldown,
  bumpTronCooldown,
  bumpTonCooldown,
} from './fetchBalance.js';
import {
  getBalanceConfig,
  normalizeAsset,
  normalizeNetwork,
  PHASE1_ASSET,
} from './networks.js';
import { syncAddressesFromTransacteller } from './store.js';

const EMPTY_HOLDINGS_MSG = 'No known token holdings';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Time budget per run. Default 10 min so extra wallets finish instead of SLA-skipping. */
function maxRunMs(kind = 'report') {
  if (kind === 'short' || kind === 'manual') {
    return Math.max(
      60_000,
      parseInt(process.env.SNAPSHOT_WATCH_SHORT_MAX_RUN_MS || '600000', 10) || 600_000,
    );
  }
  return Math.max(
    30_000,
    parseInt(process.env.SNAPSHOT_WATCH_MAX_RUN_MS || '600000', 10) || 600_000,
  );
}

function retryConfig(kind = 'report') {
  const maxAttempts = Math.max(
    1,
    parseInt(process.env.SNAPSHOT_WATCH_FETCH_RETRIES || '2', 10) || 2,
  );
  const defaultRl = kind === 'report' ? '2' : '8';
  const rateLimitMaxAttempts = Math.max(
    maxAttempts,
    parseInt(process.env.SNAPSHOT_WATCH_RATELIMIT_RETRIES || defaultRl, 10) ||
      Number(defaultRl),
  );
  return { maxAttempts, rateLimitMaxAttempts };
}

function isRateLimitError(result) {
  const msg = String(result?.error || result?.status || '').trim();
  if (!msg || /^\d+$/.test(msg)) return false;
  return /rate.?limit|max calls|too many requests|\b429\b/i.test(msg);
}

function isTransientNetworkError(result) {
  const msg = String(result?.error || result?.status || '');
  return /econnreset|econnrefused|etimedout|epipe|fetch failed|network|socket|aborted|timeout/i.test(
    msg,
  );
}

function msLeft(deadlineMs) {
  return Math.max(0, deadlineMs - Date.now());
}

async function insertBalanceRow(
  db,
  balT,
  { runId, addressId, network, address, asset, balance, raw, status, error },
) {
  const [insBal] = await db.query(
    `INSERT INTO \`${balT}\`
      (run_id, address_id, network, address, asset, balance, raw_balance, status, error_message, captured_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      runId,
      addressId,
      network,
      address,
      asset,
      balance,
      raw,
      status,
      error || null,
      new Date(),
    ],
  );
  return insBal.insertId;
}

async function insertBalanceRows(db, balT, rows) {
  const capturedAt = new Date();
  const chunkSize = 40;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const placeholders = chunk.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
    const params = chunk.flatMap((r) => [
      r.runId,
      r.addressId,
      r.network,
      r.address,
      r.asset,
      r.balance,
      r.raw,
      r.status,
      r.error || null,
      capturedAt,
    ]);
    await db.query(
      `INSERT INTO \`${balT}\`
        (run_id, address_id, network, address, asset, balance, raw_balance, status, error_message, captured_at)
       VALUES ${placeholders}`,
      params,
    );
  }
}

/**
 * @param {(cfg: any, address: string) => Promise<any>} fetchFn
 * @param {import('./networks.js').BalanceConfig} cfg
 * @param {string} plainAddress
 * @param {{ network: string, addressId: number, deadlineMs: number, runKind?: string }} ctx
 */
async function fetchWithRetry(
  fetchFn,
  cfg,
  plainAddress,
  { network, addressId, deadlineMs, runKind = 'report' },
) {
  const { maxAttempts, rateLimitMaxAttempts } = retryConfig(runKind);
  let last = {
    balance: null,
    raw: null,
    holdings: [],
    status: 'error',
    error: 'No attempt made',
  };
  let attempt = 0;
  let rateLimitHits = 0;

  while (true) {
    if (msLeft(deadlineMs) < 1500) {
      return {
        ...last,
        status: 'error',
        error: last.error
          ? `${last.error} (stopped: run deadline)`
          : 'Stopped: run deadline',
      };
    }

    attempt += 1;
    last = await fetchFn(cfg, plainAddress);
    if (last.status === 'ok' || last.status === 'unsupported') {
      return last;
    }

    const rateLimited = isRateLimitError(last);
    const transient = isTransientNetworkError(last);
    if (rateLimited || transient) {
      rateLimitHits += 1;
      if (rateLimitHits >= rateLimitMaxAttempts) {
        console.error(
          `[snapshot-watch] ${network} id=${addressId} gave up after ${rateLimitHits} transient retries`,
        );
        return last;
      }
      const coolMin = runKind === 'report' ? 800 : 1500;
      const coolMax = runKind === 'report' ? 2000 : 4000;
      const delay = Math.min(
        msLeft(deadlineMs) - 1000,
        randomRetryDelayMs(coolMin, coolMax),
      );
      if (delay < 400) return last;
      if (cfg.kind === 'evm-token') {
        bumpEvmCooldown(delay);
        if (rateLimited) void penalizeEtherscanQueue(delay);
      }
      if (cfg.kind === 'tron-token') bumpTronCooldown(delay);
      if (cfg.kind === 'ton-token') bumpTonCooldown(delay);
      console.warn(
        `[snapshot-watch] ${network} id=${addressId} ${rateLimited ? 'rate-limited' : 'network-error'} (hit ${rateLimitHits}/${rateLimitMaxAttempts}, ${Math.round(msLeft(deadlineMs) / 1000)}s left): ${last.error || last.status} — cool-down ${delay}ms`,
      );
      await sleep(delay);
      continue;
    }

    if (attempt >= maxAttempts) {
      return last;
    }
    const delay = Math.min(msLeft(deadlineMs) - 1000, randomRetryDelayMs(800, 2000));
    if (delay < 300) return last;
    console.warn(
      `[snapshot-watch] ${network} id=${addressId} attempt ${attempt}/${maxAttempts} failed: ${last.error || last.status} — retry in ${delay}ms`,
    );
    await sleep(delay);
  }
}

async function fetchBalanceWithRetry(cfg, plainAddress, ctx) {
  return fetchWithRetry(fetchAssetBalance, cfg, plainAddress, ctx);
}

async function fetchHoldingsWithRetry(cfg, plainAddress, ctx) {
  return fetchWithRetry(fetchEvmTokenHoldings, cfg, plainAddress, ctx);
}

/**
 * @param {{ kind?: 'report' | 'short' | 'manual' }} [opts]
 */
export async function runSnapshotOnce(opts = {}) {
  return runWithEtherscanExclusive('snapshot', () => executeSnapshotOnce(opts));
}

/**
 * @param {{ kind?: 'report' | 'short' | 'manual' }} [opts]
 */
async function executeSnapshotOnce({ kind = 'report' } = {}) {
  const runKind = ['report', 'short', 'manual'].includes(kind) ? kind : 'report';
  await ensureSchema();
  try {
    await syncAddressesFromTransacteller();
  } catch (err) {
    console.warn(
      `[snapshot-watch] transacteller address sync failed: ${err.message}`,
    );
  }
  const db = getPool();
  const addrT = addressesTable();
  const runT = runsTable();
  const balT = balancesTable();

  const [active] = await db.query(
    `SELECT id, started_at FROM \`${runT}\` WHERE status = 'running' ORDER BY id DESC LIMIT 1`,
  );
  if (active.length) {
    const stuckId = active[0].id;
    const ageMs = Date.now() - new Date(active[0].started_at).getTime();
    if (Number.isFinite(ageMs) && ageMs > 12 * 60 * 1000) {
      await db.query(
        `UPDATE \`${runT}\`
         SET finished_at = ?, status = 'error', note = COALESCE(note, 'Marked stale after crash')
         WHERE id = ? AND status = 'running'`,
        [new Date(), stuckId],
      );
    } else {
      throw new Error(`Snapshot run #${stuckId} is already in progress`);
    }
  }

  const [addresses] = await db.query(
    `SELECT id, network, address, label, asset
     FROM \`${addrT}\`
     WHERE enabled = 1
     ORDER BY network, id`,
  );

  const startedAt = new Date();
  const budgetMs = maxRunMs(runKind);
  const deadlineMs = startedAt.getTime() + budgetMs;
  const [ins] = await db.query(
    `INSERT INTO \`${runT}\` (started_at, status, run_kind, address_count) VALUES (?, 'running', ?, ?)`,
    [startedAt, runKind, addresses.length],
  );
  const runId = ins.insertId;

  console.log(
    `[snapshot-watch] run #${runId} kind=${runKind} started — budget ${Math.round(budgetMs / 1000)}s for ${addresses.length} addresses`,
  );

  let ok = 0;
  let errors = 0;
  let deadlineLogged = false;
  const skipMsg =
    runKind === 'report'
      ? 'Skipped: run deadline (hourly report SLA)'
      : 'Skipped: run deadline (time budget)';
  /** @type {{ row: any, network: string, asset: string, cfg: any, plainAddress: string, errorRowId: number, evmHoldings: boolean }[]} */
  const rateLimitFailures = [];

  try {
    for (const row of addresses) {
      if (msLeft(deadlineMs) < 2000) {
        if (!deadlineLogged) {
          deadlineLogged = true;
          console.warn(
            `[snapshot-watch] run #${runId}: deadline reached — skipping remaining addresses`,
          );
        }
        errors += 1;
        await db.query(
          `INSERT INTO \`${balT}\`
            (run_id, address_id, network, address, asset, balance, raw_balance, status, error_message, captured_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            runId,
            row.id,
            normalizeNetwork(row.network),
            row.address,
            normalizeAsset(row.asset || PHASE1_ASSET),
            null,
            null,
            'error',
            skipMsg,
            new Date(),
          ],
        );
        continue;
      }

      const network = normalizeNetwork(row.network);
      const asset = normalizeAsset(row.asset || PHASE1_ASSET);
      const cfg = getBalanceConfig(network, asset);

      let plainAddress;
      try {
        plainAddress = decryptAddress(row.address);
      } catch (err) {
        errors += 1;
        await db.query(
          `INSERT INTO \`${balT}\`
            (run_id, address_id, network, address, asset, balance, raw_balance, status, error_message, captured_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            runId,
            row.id,
            network,
            row.address,
            asset,
            null,
            null,
            'error',
            `Decrypt failed: ${err.message}`,
            new Date(),
          ],
        );
        continue;
      }

      const useHoldings = Boolean(cfg && cfg.kind === 'evm-token' && cfg.chainId);
      const result = !cfg
        ? {
            balance: null,
            raw: null,
            holdings: [],
            status: 'unsupported',
            error: `Unsupported pair ${network}/${asset}`,
          }
        : useHoldings
          ? await fetchHoldingsWithRetry(cfg, plainAddress, {
              network,
              addressId: row.id,
              deadlineMs,
              runKind,
            })
          : await fetchBalanceWithRetry(cfg, plainAddress, {
              network,
              addressId: row.id,
              deadlineMs,
              runKind,
            });

      const status = result.status || 'error';
      if (status === 'ok' && useHoldings) {
        const holdings = Array.isArray(result.holdings) ? result.holdings : [];
        ok += 1;
        if (!holdings.length) {
          await insertBalanceRow(db, balT, {
            runId,
            addressId: row.id,
            network,
            address: row.address,
            asset,
            balance: null,
            raw: null,
            status: 'ok',
            error: EMPTY_HOLDINGS_MSG,
          });
        } else {
          await insertBalanceRows(
            db,
            balT,
            holdings.map((h) => ({
              runId,
              addressId: row.id,
              network,
              address: row.address,
              asset: h.asset,
              balance: h.balance,
              raw: h.raw,
              status: 'ok',
              error: null,
            })),
          );
          console.log(
            `[snapshot-watch] run #${runId}: ${network} id=${row.id} ${holdings.length} token(s)`,
          );
        }
        continue;
      }

      if (status === 'ok') ok += 1;
      else errors += 1;

      const errorRowId = await insertBalanceRow(db, balT, {
        runId,
        addressId: row.id,
        network,
        address: row.address,
        asset,
        balance: result.balance ?? null,
        raw: result.raw ?? null,
        status,
        error: result.error || null,
      });

      if (status !== 'ok' && cfg && isRateLimitError(result)) {
        rateLimitFailures.push({
          row,
          network,
          asset,
          cfg,
          plainAddress,
          errorRowId,
          evmHoldings: useHoldings,
        });
      }
    }

    if (rateLimitFailures.length && msLeft(deadlineMs) >= 15_000) {
      console.warn(
        `[snapshot-watch] run #${runId}: ${rateLimitFailures.length} rate-limit leftover(s) — quick final pass (${Math.round(msLeft(deadlineMs) / 1000)}s left)`,
      );
      await sleep(Math.min(2000, msLeft(deadlineMs) / 4));
      for (const fail of rateLimitFailures) {
        if (msLeft(deadlineMs) < 3000) break;
        const result = fail.evmHoldings
          ? await fetchHoldingsWithRetry(fail.cfg, fail.plainAddress, {
              network: fail.network,
              addressId: fail.row.id,
              deadlineMs,
              runKind,
            })
          : await fetchBalanceWithRetry(fail.cfg, fail.plainAddress, {
              network: fail.network,
              addressId: fail.row.id,
              deadlineMs,
              runKind,
            });
        if (result.status !== 'ok') continue;

        await db.query(`DELETE FROM \`${balT}\` WHERE id = ?`, [fail.errorRowId]);
        if (fail.evmHoldings) {
          const holdings = Array.isArray(result.holdings) ? result.holdings : [];
          if (!holdings.length) {
            await insertBalanceRow(db, balT, {
              runId,
              addressId: fail.row.id,
              network: fail.network,
              address: fail.row.address,
              asset: fail.asset,
              balance: null,
              raw: null,
              status: 'ok',
              error: EMPTY_HOLDINGS_MSG,
            });
          } else {
            await insertBalanceRows(
              db,
              balT,
              holdings.map((h) => ({
                runId,
                addressId: fail.row.id,
                network: fail.network,
                address: fail.row.address,
                asset: h.asset,
                balance: h.balance,
                raw: h.raw,
                status: 'ok',
                error: null,
              })),
            );
          }
        } else {
          await insertBalanceRow(db, balT, {
            runId,
            addressId: fail.row.id,
            network: fail.network,
            address: fail.row.address,
            asset: fail.asset,
            balance: result.balance ?? null,
            raw: result.raw ?? null,
            status: 'ok',
            error: null,
          });
        }
        ok += 1;
        errors = Math.max(0, errors - 1);
        console.log(
          `[snapshot-watch] run #${runId}: recovered ${fail.network}/${fail.asset} id=${fail.row.id} on final pass`,
        );
      }
    }

    const finishedAt = new Date();
    const elapsedSec = Math.round((finishedAt - startedAt) / 1000);
    await db.query(
      `UPDATE \`${runT}\`
       SET finished_at = ?, status = 'done', ok_count = ?, error_count = ?
       WHERE id = ?`,
      [finishedAt, ok, errors, runId],
    );

    console.log(
      `[snapshot-watch] run #${runId} kind=${runKind} done in ${elapsedSec}s: ${ok} ok, ${errors} err / ${addresses.length} addresses`,
    );

    return {
      id: runId,
      startedAt: startedAt.toISOString(),
      status: 'done',
      ok,
      errors,
      addressCount: addresses.length,
      kind: runKind,
    };
  } catch (err) {
    try {
      await db.query(
        `UPDATE \`${runT}\`
         SET finished_at = ?, status = 'error', ok_count = ?, error_count = ?,
             note = ?
         WHERE id = ? AND status = 'running'`,
        [
          new Date(),
          ok,
          errors,
          `Run aborted: ${err instanceof Error ? err.message : String(err)}`.slice(
            0,
            500,
          ),
          runId,
        ],
      );
    } catch (closeErr) {
      console.error(
        `[snapshot-watch] failed to finalize run #${runId}:`,
        closeErr instanceof Error ? closeErr.message : closeErr,
      );
    }
    throw err;
  }
}
