import './bootstrap/loadEnv.js';
import mysql from 'mysql2/promise';
import {
  encryptAddress,
  isEncryptedAddress,
} from '@op-tools/shared-crypto';

let pool;

export function getPool() {
  if (pool) return pool;
  pool = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'trondatabase',
    port: parseInt(process.env.DB_PORT || '3306', 10) || 3306,
    waitForConnections: true,
    connectionLimit: parseInt(process.env.SNAPSHOT_WATCH_DB_POOL || '5', 10) || 5,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
    idleTimeout: 60000,
  });
  return pool;
}

export function addressesTable() {
  return process.env.SNAPSHOT_WATCH_ADDRESSES_TABLE?.trim() || 'snapshot_watch_addresses';
}

export function runsTable() {
  return process.env.SNAPSHOT_WATCH_RUNS_TABLE?.trim() || 'snapshot_watch_runs';
}

export function balancesTable() {
  return process.env.SNAPSHOT_WATCH_BALANCES_TABLE?.trim() || 'snapshot_watch_balances';
}

let schemaReady = false;

export async function ensureSchema() {
  if (schemaReady) return;
  const db = getPool();
  const addr = addressesTable();
  const runs = runsTable();
  const bal = balancesTable();

  await db.query(`
    CREATE TABLE IF NOT EXISTS \`${addr}\` (
      id INT AUTO_INCREMENT PRIMARY KEY,
      network VARCHAR(32) NOT NULL,
      address TEXT NOT NULL COMMENT 'AES-256-GCM encrypted via ADDRESS_ENCRYPTION_KEY',
      label VARCHAR(255) NULL,
      asset VARCHAR(32) NOT NULL DEFAULT 'USDT' COMMENT 'fetch sentinel from network (not watch identity)',
      enabled TINYINT(1) NOT NULL DEFAULT 1,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uk_net_addr (network, address(191)),
      KEY idx_enabled (enabled)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS \`${runs}\` (
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      started_at DATETIME(3) NOT NULL,
      finished_at DATETIME(3) NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'running',
      address_count INT NOT NULL DEFAULT 0,
      ok_count INT NOT NULL DEFAULT 0,
      error_count INT NOT NULL DEFAULT 0,
      note VARCHAR(512) NULL,
      KEY idx_started (started_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS \`${bal}\` (
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      run_id BIGINT NOT NULL,
      address_id INT NOT NULL,
      network VARCHAR(32) NOT NULL,
      address TEXT NOT NULL COMMENT 'AES-256-GCM encrypted (same as addresses table)',
      asset VARCHAR(32) NOT NULL DEFAULT 'USDT',
      balance DECIMAL(36,18) NULL,
      raw_balance VARCHAR(64) NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'ok',
      error_message VARCHAR(512) NULL,
      captured_at DATETIME(3) NOT NULL,
      KEY idx_run (run_id),
      KEY idx_address_run (address_id, run_id),
      KEY idx_net_asset (network, asset, run_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await widenAddressColumns(db, addr, bal);
  await migratePlaintextAddresses(db, addr);
  await ensureRunKindColumn(db, runs);
  await widenAssetColumns(db, addr, bal);

  schemaReady = true;
  console.log('[snapshot-watch] schema ready');
}

/** report = hourly/manual for diffs; short = 10‑min chart samples */
async function ensureRunKindColumn(db, runsTableName) {
  try {
    const [rows] = await db.query(
      `SELECT COUNT(*) AS cnt
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = ?
         AND COLUMN_NAME = 'run_kind'`,
      [runsTableName],
    );
    if (Number(rows?.[0]?.cnt) === 0) {
      await db.query(
        `ALTER TABLE \`${runsTableName}\`
         ADD COLUMN run_kind VARCHAR(16) NOT NULL DEFAULT 'report'
         AFTER status`,
      );
      await db.query(
        `ALTER TABLE \`${runsTableName}\` ADD KEY idx_kind_started (run_kind, started_at)`,
      );
      console.log('[snapshot-watch] Added column snapshot_watch_runs.run_kind');
    }
  } catch (err) {
    if (err.code !== 'ER_DUP_FIELDNAME' && err.code !== 'ER_DUP_KEYNAME') {
      console.warn('[snapshot-watch] ensure run_kind:', err.message);
    }
  }
}

async function widenAddressColumns(db, addrTable, balTable) {
  try {
    // Legacy: watch rows used to be unique on network+address+asset.
    const [legacy] = await db.query(
      `SHOW INDEX FROM \`${addrTable}\` WHERE Key_name = 'uk_net_addr_asset'`,
    );
    if (legacy.length) {
      await db.query(`ALTER TABLE \`${addrTable}\` DROP INDEX uk_net_addr_asset`);
    }
  } catch (err) {
    if (!/check that it exists|Can't DROP/i.test(err.message)) {
      console.warn('[snapshot-watch] drop index:', err.message);
    }
  }

  await db.query(`ALTER TABLE \`${addrTable}\` MODIFY COLUMN address TEXT NOT NULL`);
  await db.query(`ALTER TABLE \`${balTable}\` MODIFY COLUMN address TEXT NOT NULL`);

  // Ciphertext uniqueness is best-effort; app enforces network+plaintext uniqueness.
  // May fail until consolidateWatchlistAddresses removes logical duplicates — retried after.
  await tryAddNetAddrUnique(db, addrTable);
}

export async function tryAddNetAddrUnique(db, addrTableName) {
  const addrTable = addrTableName || addressesTable();
  const pool = db || getPool();
  try {
    const [have] = await pool.query(
      `SHOW INDEX FROM \`${addrTable}\` WHERE Key_name = 'uk_net_addr'`,
    );
    if (have.length) return true;
    await pool.query(
      `ALTER TABLE \`${addrTable}\` ADD UNIQUE KEY uk_net_addr (network, address(191))`,
    );
    console.log('[snapshot-watch] added unique key uk_net_addr');
    return true;
  } catch (err) {
    if (/Duplicate key name/i.test(err.message)) return true;
    console.warn('[snapshot-watch] add unique key uk_net_addr:', err.message);
    return false;
  }
}

/**
 * Encrypt any plaintext address rows (idempotent).
 */
async function migratePlaintextAddresses(db, addrTable) {
  if (!process.env.ADDRESS_ENCRYPTION_KEY?.trim()) {
    console.warn(
      '[snapshot-watch] ADDRESS_ENCRYPTION_KEY not set — skipping encrypt migration',
    );
    return;
  }

  const [rows] = await db.query(
    `SELECT id, network, address FROM \`${addrTable}\``,
  );
  let migrated = 0;
  for (const row of rows) {
    if (isEncryptedAddress(row.address)) continue;
    try {
      const encrypted = encryptAddress(row.address, row.network);
      await db.query(`UPDATE \`${addrTable}\` SET address = ? WHERE id = ?`, [
        encrypted,
        row.id,
      ]);
      migrated += 1;
    } catch (err) {
      console.error(
        `[snapshot-watch] failed to encrypt address id=${row.id}:`,
        err.message,
      );
    }
  }
  if (migrated) {
    console.log(`[snapshot-watch] encrypted ${migrated} plaintext address(es)`);
  }
}

async function widenAssetColumns(db, addrTable, balTable) {
  try {
    await db.query(`ALTER TABLE \`${addrTable}\` MODIFY COLUMN asset VARCHAR(64) NOT NULL DEFAULT 'USDT'`);
    await db.query(`ALTER TABLE \`${balTable}\` MODIFY COLUMN asset VARCHAR(64) NOT NULL DEFAULT 'USDT'`);
  } catch (err) {
    console.warn('[snapshot-watch] widen asset columns:', err.message);
  }
}

