import {
  decryptAddress,
  encryptAddress,
  isEncryptedAddress,
} from '@op-tools/shared-crypto';
import {
  addressesTable,
  balancesTable,
  ensureSchema,
  getPool,
  runsTable,
} from './db.js';
import {
  canonicalizeAsset,
  rawSymbolsForCanonical,
} from './assetAliases.js';
import {
  defaultAssetForNetwork,
  isSupportedPair,
  NETWORK_USDT,
  normalizeAsset,
  normalizeNetwork,
  PHASE1_ASSET,
  TRANSACTELLER_NETWORKS,
} from './networks.js';

function requireEncryptionKey() {
  if (!process.env.ADDRESS_ENCRYPTION_KEY?.trim()) {
    throw new Error('ADDRESS_ENCRYPTION_KEY is not set in .env');
  }
}

function toPlainAddress(value) {
  try {
    return decryptAddress(value);
  } catch {
    return value;
  }
}

export async function listAddresses({ enabledOnly = false } = {}) {
  await ensureSchema();
  const db = getPool();
  const t = addressesTable();
  const clauses = [];
  if (enabledOnly) clauses.push('enabled = 1');
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const [rows] = await db.query(
    `SELECT id, network, address, label, asset, enabled, created_at, updated_at
     FROM \`${t}\` ${where}
     ORDER BY network, id`,
  );
  return rows.map(mapAddress);
}

/**
 * Watch-list identity is network + address only.
 * `asset` on the row is an internal fetch sentinel (USDT → EVM holdings, BTC → native, …).
 */
export async function createAddress({ network, address, label, enabled = true }) {
  await ensureSchema();
  requireEncryptionKey();
  const net = normalizeNetwork(network);
  if (!TRANSACTELLER_NETWORKS.includes(net)) {
    throw new Error(`Unsupported network: ${network}`);
  }
  const addr = String(address || '').trim();
  if (!addr) throw new Error('address is required');
  const assetSym = defaultAssetForNetwork(net);
  if (!assetSym || !isSupportedPair(net, assetSym)) {
    throw new Error(`Network ${net} is not supported for snapshot watch`);
  }

  const db = getPool();
  const t = addressesTable();
  const [existing] = await db.query(
    `SELECT id, network, address FROM \`${t}\` WHERE network = ?`,
    [net],
  );
  for (const row of existing) {
    let plain;
    try {
      plain = decryptAddress(row.address);
    } catch {
      continue;
    }
    if (samePlainAddress(net, plain, addr)) {
      throw new Error('Address already exists for this network');
    }
  }

  const encrypted = encryptAddress(addr, net);

  try {
    const [res] = await db.query(
      `INSERT INTO \`${t}\` (network, address, label, asset, enabled)
       VALUES (?, ?, ?, ?, ?)`,
      [net, encrypted, label || null, assetSym, enabled ? 1 : 0],
    );
    const [rows] = await db.query(`SELECT * FROM \`${t}\` WHERE id = ?`, [res.insertId]);
    return mapAddress(rows[0]);
  } catch (err) {
    if (String(err.message || '').includes('Duplicate')) {
      throw new Error('Address already exists for this network');
    }
    throw err;
  }
}

export async function updateAddress(id, patch) {
  await ensureSchema();
  const db = getPool();
  const t = addressesTable();
  const fields = [];
  const params = [];
  if (patch.label !== undefined) {
    fields.push('label = ?');
    params.push(patch.label || null);
  }
  if (patch.enabled !== undefined) {
    fields.push('enabled = ?');
    params.push(patch.enabled ? 1 : 0);
  }
  if (!fields.length) throw new Error('Nothing to update');
  params.push(id);
  await db.query(`UPDATE \`${t}\` SET ${fields.join(', ')} WHERE id = ?`, params);
  const [rows] = await db.query(`SELECT * FROM \`${t}\` WHERE id = ?`, [id]);
  if (!rows[0]) throw new Error('Address not found');
  return mapAddress(rows[0]);
}

export async function deleteAddress(id) {
  await ensureSchema();
  const db = getPool();
  const t = addressesTable();
  const [res] = await db.query(`DELETE FROM \`${t}\` WHERE id = ?`, [id]);
  if (!res.affectedRows) throw new Error('Address not found');
  return { ok: true };
}

function transactellerAddressesTable() {
  return (
    process.env.ADDRESS_MONITORING_TABLE?.trim() ||
    process.env.TRANSACTELLER_ADDRESSES_TABLE?.trim() ||
    'transacteller_addresses'
  );
}

function plainAddressKey(network, plain) {
  const net = normalizeNetwork(network);
  const cfg = NETWORK_USDT[net];
  const value = String(plain || '').trim();
  const keyAddr =
    cfg?.kind === 'evm' || NATIVE_BALANCE_CONFIGS_KIND_EVM.has(net)
      ? value.toLowerCase()
      : value;
  return `${net}|${keyAddr}`;
}

function samePlainAddress(network, a, b) {
  return plainAddressKey(network, a) === plainAddressKey(network, b);
}

const NATIVE_BALANCE_CONFIGS_KIND_EVM = new Set(['SONIC', 'KCC']);

/**
 * One watch row per network+address. Collapse legacy asset-keyed duplicates
 * and normalize the internal fetch sentinel to defaultAssetForNetwork.
 */
export async function consolidateWatchlistAddresses() {
  await ensureSchema();
  requireEncryptionKey();
  const db = getPool();
  const snapT = addressesTable();
  const balT = balancesTable();

  const [snapRows] = await db.query(
    `SELECT id, network, address, label, enabled, asset FROM \`${snapT}\` ORDER BY id`,
  );

  /** @type {Map<string, any[]>} */
  const groups = new Map();
  for (const row of snapRows) {
    let plain;
    try {
      plain = decryptAddress(row.address);
    } catch {
      continue;
    }
    if (!plain) continue;
    const key = plainAddressKey(row.network, plain);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ ...row, plain });
  }

  let removed = 0;
  let normalized = 0;

  for (const rows of groups.values()) {
    const net = normalizeNetwork(rows[0].network);
    const wantAsset = defaultAssetForNetwork(net) || PHASE1_ASSET;
    rows.sort((a, b) => {
      const ae = a.enabled ? 1 : 0;
      const be = b.enabled ? 1 : 0;
      if (be !== ae) return be - ae;
      const aa = normalizeAsset(a.asset) === wantAsset ? 1 : 0;
      const ba = normalizeAsset(b.asset) === wantAsset ? 1 : 0;
      if (ba !== aa) return ba - aa;
      return a.id - b.id;
    });
    const keep = rows[0];
    if (normalizeAsset(keep.asset) !== wantAsset) {
      await db.query(`UPDATE \`${snapT}\` SET asset = ? WHERE id = ?`, [
        wantAsset,
        keep.id,
      ]);
      normalized += 1;
    }
    for (const drop of rows.slice(1)) {
      await db.query(`UPDATE \`${balT}\` SET address_id = ? WHERE address_id = ?`, [
        keep.id,
        drop.id,
      ]);
      await db.query(`DELETE FROM \`${snapT}\` WHERE id = ?`, [drop.id]);
      removed += 1;
    }
  }

  if (removed || normalized) {
    console.log(
      `[snapshot-watch] watchlist consolidate: removed ${removed} duplicate(s), normalized ${normalized} asset sentinel(s)`,
    );
  }
  return { removed, normalized };
}

/**
 * Copy every Transacteller monitoring wallet onto the snapshot watch-list.
 * Identity = network + address (EVM holdings / native coin chosen by network).
 */
export async function syncAddressesFromTransacteller() {
  await ensureSchema();
  requireEncryptionKey();
  await consolidateWatchlistAddresses();
  const db = getPool();
  const snapT = addressesTable();
  const ttTable = transactellerAddressesTable();

  const [ttRows] = await db.query(
    `SELECT id, network, address, label FROM \`${ttTable}\` ORDER BY network, id`,
  );
  const [snapRows] = await db.query(
    `SELECT id, network, address, label, enabled, asset FROM \`${snapT}\``,
  );

  const existing = new Map();
  for (const row of snapRows) {
    let plain;
    try {
      plain = decryptAddress(row.address);
    } catch {
      continue;
    }
    if (!plain) continue;
    existing.set(plainAddressKey(row.network, plain), row);
  }

  let created = 0;
  let enabled = 0;
  let skipped = 0;

  for (const row of ttRows) {
    const net = normalizeNetwork(row.network);
    const asset = defaultAssetForNetwork(net);
    if (!asset || !isSupportedPair(net, asset)) {
      skipped += 1;
      continue;
    }
    let plain;
    try {
      plain = decryptAddress(row.address);
    } catch {
      skipped += 1;
      continue;
    }
    if (!plain || String(plain).startsWith('enc:')) {
      skipped += 1;
      continue;
    }

    const key = plainAddressKey(net, plain);
    const have = existing.get(key);
    if (have) {
      if (!have.enabled) {
        await db.query(`UPDATE \`${snapT}\` SET enabled = 1 WHERE id = ?`, [have.id]);
        have.enabled = 1;
        enabled += 1;
      }
      continue;
    }

    try {
      const createdRow = await createAddress({
        network: net,
        address: plain,
        label: row.label?.trim() || `tt#${row.id}`,
        enabled: true,
      });
      existing.set(key, { id: createdRow.id, enabled: 1 });
      created += 1;
    } catch (err) {
      if (/already exists/i.test(String(err.message || err))) {
        skipped += 1;
        continue;
      }
      throw err;
    }
  }

  console.log(
    `[snapshot-watch] transacteller sync: +${created} new, re-enabled ${enabled}, skipped ${skipped} (unsupported/undecryptable)`,
  );
  return { created, enabled, skipped, scanned: ttRows.length };
}

/**
 * Load a completed run by id, or throw.
 * @param {import('mysql2/promise').Pool} db
 * @param {string} runT
 * @param {number} id
 */
/** Report/manual runs drive the diff table; short runs are chart samples. */
const REPORT_KIND_SQL = `(run_kind IS NULL OR run_kind IN ('report', 'manual'))`;

async function getDoneRunById(db, runT, id) {
  const [rows] = await db.query(
    `SELECT id, started_at, finished_at, status, run_kind, address_count, ok_count, error_count, note
     FROM \`${runT}\`
     WHERE id = ? AND status = 'done'
     LIMIT 1`,
    [id],
  );
  if (!rows.length) {
    throw new Error(`Completed run #${id} not found`);
  }
  return rows[0];
}

/**
 * Compare two snapshot runs (Previous → Current).
 * Omit ids to use latest done vs the one before it.
 * @param {{ changesOnly?: boolean, currentRunId?: number | null, previousRunId?: number | null }} opts
 */
export async function getLatestDiff({
  changesOnly = false,
  currentRunId = null,
  previousRunId = null,
} = {}) {
  await ensureSchema();
  const db = getPool();
  const runT = runsTable();
  const balT = balancesTable();
  const addrT = addressesTable();

  let current;
  let previous = null;

  if (currentRunId != null) {
    current = await getDoneRunById(db, runT, Number(currentRunId));
    if (previousRunId != null) {
      previous = await getDoneRunById(db, runT, Number(previousRunId));
      if (Number(previous.id) >= Number(current.id)) {
        throw new Error(
          `Previous run (#${previous.id}) must be older than current (#${current.id})`,
        );
      }
    } else {
      const [older] = await db.query(
        `SELECT id, started_at, finished_at, status, run_kind, address_count, ok_count, error_count, note
         FROM \`${runT}\`
         WHERE status = 'done' AND ${REPORT_KIND_SQL} AND id < ?
         ORDER BY id DESC
         LIMIT 1`,
        [current.id],
      );
      previous = older[0] || null;
    }
  } else {
    const [runs] = await db.query(
      `SELECT id, started_at, finished_at, status, run_kind, address_count, ok_count, error_count, note
       FROM \`${runT}\`
       WHERE status = 'done' AND ${REPORT_KIND_SQL}
       ORDER BY id DESC
       LIMIT 2`,
    );

    if (!runs.length) {
      return {
        success: true,
        currentRun: null,
        previousRun: null,
        rows: [],
      };
    }

    current = runs[0];
    previous = runs[1] || null;
  }

  const [currentBalances] = await db.query(
    `SELECT b.*, a.label
     FROM \`${balT}\` b
     LEFT JOIN \`${addrT}\` a ON a.id = b.address_id
     WHERE b.run_id = ?`,
    [current.id],
  );

  /** @type {Map<string, any>} */
  const prevMap = new Map();
  if (previous) {
    const [prevBalances] = await db.query(
      `SELECT * FROM \`${balT}\` WHERE run_id = ?`,
      [previous.id],
    );
    for (const row of prevBalances) {
      prevMap.set(balanceKey(row), row);
    }
  }

  let rows = currentBalances.map((cur) => {
    const prev = prevMap.get(balanceKey(cur)) || null;
    const currentBal = cur.balance != null ? Number(cur.balance) : null;
    const previousBal = prev?.balance != null ? Number(prev.balance) : null;
    let delta = null;
    let direction = 'none';
    if (currentBal != null && previousBal != null) {
      delta = currentBal - previousBal;
      if (delta > 0) direction = 'up';
      else if (delta < 0) direction = 'down';
      else direction = 'flat';
    } else if (currentBal != null && previousBal == null && previous) {
      direction = 'new';
    } else if (currentBal == null && previousBal != null) {
      direction = 'missing';
      delta = previousBal != null ? -previousBal : null;
    }

    return {
      addressId: cur.address_id,
      network: cur.network,
      address: toPlainAddress(cur.address),
      label: cur.label || null,
      asset: canonicalizeAsset({ asset: cur.asset }),
      previousBalance: previousBal,
      currentBalance: currentBal,
      delta,
      direction,
      currentStatus: cur.status,
      previousStatus: prev?.status || null,
      errorMessage: cur.error_message || null,
    };
  });

  if (previous) {
    const curKeys = new Set(currentBalances.map((c) => balanceKey(c)));
    for (const [key, prev] of prevMap) {
      if (curKeys.has(key)) continue;
      // Skip zero/null previous balances — not a real disappearance.
      if (prev.balance == null || Number(prev.balance) === 0) continue;
      if (prev.status && prev.status !== 'ok') continue;
      rows.push({
        addressId: prev.address_id,
        network: prev.network,
        address: toPlainAddress(prev.address),
        label: null,
        asset: canonicalizeAsset({ asset: prev.asset }),
        previousBalance: prev.balance != null ? Number(prev.balance) : null,
        currentBalance: null,
        delta: prev.balance != null ? -Number(prev.balance) : null,
        direction: 'missing',
        currentStatus: 'missing',
        previousStatus: prev.status,
        errorMessage: 'Present in previous snapshot, missing in current',
      });
    }
  }

  if (changesOnly) {
    rows = rows.filter(
      (r) => r.direction === 'up' || r.direction === 'down' || r.direction === 'missing',
    );
  }

  rows.sort((a, b) => {
    const rank = { missing: 0, down: 1, up: 2, new: 3, flat: 4, none: 5 };
    return (
      (rank[a.direction] ?? 9) - (rank[b.direction] ?? 9) ||
      a.network.localeCompare(b.network) ||
      String(a.asset || '').localeCompare(String(b.asset || ''))
    );
  });

  return {
    success: true,
    currentRun: mapRun(current),
    previousRun: previous ? mapRun(previous) : null,
    rows,
  };
}

export async function listRuns({ limit = 20, status, kind } = {}) {
  await ensureSchema();
  const db = getPool();
  const lim = Math.min(100, Math.max(1, limit));
  const clauses = [];
  const params = [];
  if (status) {
    clauses.push('status = ?');
    params.push(String(status));
  }
  if (kind === 'report') {
    clauses.push(REPORT_KIND_SQL);
  } else if (kind === 'short') {
    clauses.push(`run_kind = 'short'`);
  } else if (kind) {
    clauses.push('run_kind = ?');
    params.push(String(kind));
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const [rows] = await db.query(
    `SELECT id, started_at, finished_at, status, run_kind, address_count, ok_count, error_count, note
     FROM \`${runsTable()}\`
     ${where}
     ORDER BY id DESC
     LIMIT ?`,
    [...params, lim],
  );
  return rows.map(mapRun);
}

/**
 * Time series for charts. Returns absolute balances + index (baseline=100).
 * @param {{ hours?: number, addressId?: number | null }} opts
 */
export async function getBalanceHistory({ hours = 24, addressId = null } = {}) {
  await ensureSchema();
  const db = getPool();
  const runT = runsTable();
  const balT = balancesTable();
  const addrT = addressesTable();
  const windowHours = Math.min(168, Math.max(1, Number(hours) || 24));

  const params = [windowHours];
  let addressFilter = '';
  if (addressId != null && Number.isFinite(Number(addressId))) {
    addressFilter = 'AND b.address_id = ?';
    params.push(Number(addressId));
  }

  const [rows] = await db.query(
    `SELECT b.address_id, b.network, b.asset, a.label, b.balance, b.status, b.captured_at, r.id AS run_id, r.run_kind
     FROM \`${balT}\` b
     JOIN \`${runT}\` r ON r.id = b.run_id
     LEFT JOIN \`${addrT}\` a ON a.id = b.address_id
     WHERE r.status = 'done'
       AND b.status = 'ok'
       AND b.balance IS NOT NULL
       AND b.captured_at >= (UTC_TIMESTAMP(3) - INTERVAL ? HOUR)
       ${addressFilter}
     ORDER BY b.address_id ASC, b.asset ASC, b.captured_at ASC`,
    params,
  );

  /** @type {Map<string, { addressId: number, network: string, asset: string, label: string | null, points: any[] }>} */
  const bySeries = new Map();

  for (const row of rows) {
    const id = Number(row.address_id);
    const asset = String(row.asset || PHASE1_ASSET).toUpperCase();
    const key = `${id}|${asset}`;
    if (!bySeries.has(key)) {
      bySeries.set(key, {
        addressId: id,
        network: row.network,
        asset,
        label: row.label || null,
        points: [],
      });
    }
    const series = bySeries.get(key);
    const balance = Number(row.balance);
    if (!Number.isFinite(balance)) continue;
    series.points.push({
      t: row.captured_at,
      runId: row.run_id,
      kind: row.run_kind || 'report',
      balance,
    });
  }

  const series = [...bySeries.values()].map((s) => {
    const baseline = s.points[0]?.balance;
    const points = s.points.map((p) => {
      let index = null;
      if (baseline != null && baseline !== 0 && Number.isFinite(baseline)) {
        index = (p.balance / baseline) * 100;
      } else if (baseline === 0 && p.balance === 0) {
        index = 100;
      } else if (baseline === 0 && p.balance !== 0) {
        index = null;
      }
      return {
        t: p.t,
        runId: p.runId,
        kind: p.kind,
        balance: p.balance,
        index,
      };
    });
    return { ...s, points };
  });

  return {
    success: true,
    hours: windowHours,
    series,
  };
}

/**
 * Sum balances by canonical asset for one completed run (or latest report/manual).
 * USDT0 / WETH / etc. roll into USDT / ETH via assetAliases.
 * @param {{ runId?: number | null }} [opts]
 */
export async function getAssetTotals({ runId = null } = {}) {
  await ensureSchema();
  const db = getPool();
  const runT = runsTable();
  const balT = balancesTable();

  let run;
  if (runId != null && Number.isFinite(Number(runId))) {
    run = await getDoneRunById(db, runT, Number(runId));
  } else {
    const [rows] = await db.query(
      `SELECT id, started_at, finished_at, status, run_kind, address_count, ok_count, error_count, note
       FROM \`${runT}\`
       WHERE status = 'done' AND ${REPORT_KIND_SQL}
       ORDER BY id DESC
       LIMIT 1`,
    );
    run = rows[0] || null;
  }

  if (!run) {
    return { success: true, run: null, rows: [] };
  }

  const [balances] = await db.query(
    `SELECT network, asset, balance, status, address_id
     FROM \`${balT}\`
     WHERE run_id = ?
       AND status = 'ok'
       AND balance IS NOT NULL`,
    [run.id],
  );

  /** @type {Map<string, { total: number, walletKeys: Set<string>, rawSymbols: Set<string>, networks: Set<string> }>} */
  const groups = new Map();

  for (const row of balances) {
    const amount = Number(row.balance);
    if (!Number.isFinite(amount)) continue;
    const rawAsset = String(row.asset || '').trim();
    const canonical = canonicalizeAsset({ asset: rawAsset });
    if (!groups.has(canonical)) {
      groups.set(canonical, {
        total: 0,
        walletKeys: new Set(),
        rawSymbols: new Set(),
        networks: new Set(),
      });
    }
    const g = groups.get(canonical);
    g.total += amount;
    g.walletKeys.add(`${row.network}|${row.address_id}`);
    if (rawAsset) g.rawSymbols.add(rawAsset.toUpperCase());
    if (row.network) g.networks.add(String(row.network).toUpperCase());
  }

  const rows = [...groups.entries()]
    .map(([asset, g]) => ({
      asset,
      total: g.total,
      walletCount: g.walletKeys.size,
      networks: [...g.networks].sort(),
      includedSymbols: rawSymbolsForCanonical(g.rawSymbols, asset),
    }))
    .sort((a, b) => {
      // Stablecoins / majors first, then by total desc
      const rank = (s) =>
        ({ USDT: 0, USDC: 1, BTC: 2, ETH: 3, BNB: 4 }[s] ?? 50);
      const ra = rank(a.asset);
      const rb = rank(b.asset);
      if (ra !== rb) return ra - rb;
      return b.total - a.total || a.asset.localeCompare(b.asset);
    });

  return {
    success: true,
    run: mapRun(run),
    rows,
  };
}

/**
 * Stable key even if one side is still plaintext from older runs.
 * Canonicalize asset so USD0/USDT0/USDT-94B008 match USDT across runs
 * (otherwise diffs false-alarm "Present in previous, missing in current").
 */
function balanceKey(row) {
  const net = normalizeNetwork(row.network);
  let plain = String(toPlainAddress(row.address) || '').trim();
  // EVM address casing must not break USDT↔USD0 matching across runs.
  if (plain.startsWith('0x') || plain.startsWith('0X')) plain = plain.toLowerCase();
  const asset = canonicalizeAsset({
    asset: row.asset,
    tokenAddress: row.token_address || row.tokenAddress || null,
  });
  return `${net}|${plain}|${asset}`;
}

function mapAddress(row) {
  return {
    id: row.id,
    network: row.network,
    address: toPlainAddress(row.address),
    encrypted: isEncryptedAddress(row.address),
    label: row.label,
    asset: row.asset,
    enabled: Boolean(row.enabled),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRun(row) {
  return {
    id: row.id,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    status: row.status,
    kind: row.run_kind || 'report',
    addressCount: row.address_count,
    okCount: row.ok_count,
    errorCount: row.error_count,
    note: row.note ?? null,
  };
}
