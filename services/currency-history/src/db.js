import mysql from 'mysql2/promise';

const GLOBAL_KEY = '__op_tools_currency_history_mysql_pool__';

/** @type {import('mysql2/promise').Pool | undefined} */
let pool;
let tablesReady = false;

function dbConfig() {
  const host = process.env.DB_HOST?.trim();
  const user = process.env.DB_USER?.trim();
  const database = process.env.DB_NAME?.trim();
  const password = process.env.DB_PASSWORD ?? '';

  if (!host || !user || !database) {
    throw new Error(
      'Currency history needs DB_HOST, DB_USER, and DB_NAME in .env (same MySQL as the dashboard).',
    );
  }

  return {
    host,
    user,
    password,
    database,
    port: Number(process.env.DB_PORT ?? 3306),
    waitForConnections: true,
    connectionLimit: Number(process.env.CURRENCY_HISTORY_DB_POOL ?? 2),
    maxIdle: Number(process.env.CURRENCY_HISTORY_DB_MAX_IDLE ?? 1),
    idleTimeout: Number(process.env.CURRENCY_HISTORY_DB_IDLE_MS ?? 10_000),
    queueLimit: 50,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10_000,
  };
}

export function getPool() {
  if (pool) return pool;
  const g = globalThis;
  if (g[GLOBAL_KEY]) {
    pool = g[GLOBAL_KEY];
    return pool;
  }
  pool = mysql.createPool(dbConfig());
  g[GLOBAL_KEY] = pool;
  return pool;
}

export async function ensureTables() {
  if (tablesReady) return;
  const p = getPool();

  await p.query(`
    CREATE TABLE IF NOT EXISTS currency_history_assets (
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      symbol VARCHAR(32) NOT NULL,
      name VARCHAR(191) NOT NULL,
      status ENUM('active', 'delisted', 'watch') NOT NULL DEFAULT 'active',
      notes TEXT NULL,
      listed_at DATETIME(3) NULL,
      delisted_at DATETIME(3) NULL,
      created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
      UNIQUE KEY uq_currency_history_symbol (symbol),
      INDEX idx_currency_history_status (status),
      INDEX idx_currency_history_name (name)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await p.query(`
    CREATE TABLE IF NOT EXISTS currency_history_events (
      id BIGINT AUTO_INCREMENT PRIMARY KEY,
      asset_id BIGINT NOT NULL,
      type VARCHAR(32) NOT NULL,
      severity ENUM('info', 'warning', 'critical') NOT NULL DEFAULT 'info',
      title VARCHAR(255) NOT NULL,
      body TEXT NULL,
      started_at DATETIME(3) NOT NULL,
      ended_at DATETIME(3) NULL,
      source_url VARCHAR(1024) NULL,
      tags JSON NULL,
      created_by VARCHAR(64) NULL,
      created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
      INDEX idx_currency_history_events_asset_started (asset_id, started_at DESC),
      INDEX idx_currency_history_events_type (type),
      INDEX idx_currency_history_events_severity (severity),
      CONSTRAINT fk_currency_history_event_asset
        FOREIGN KEY (asset_id) REFERENCES currency_history_assets(id)
        ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  tablesReady = true;
}
