import { getMonitorsTableName, query } from "./db.server";
import { loadMonorepoEnv } from "./env.server";
import { resetMonitorColumnCache } from "./monitorColumns.server";

let ensured = false;

const MONITOR_COLUMNS: Array<{ name: string; ddl: string }> = [
  { name: "label", ddl: "VARCHAR(100) NOT NULL DEFAULT ''" },
  { name: "network", ddl: "VARCHAR(20) NOT NULL DEFAULT ''" },
  { name: "address", ddl: "TEXT NULL" },
  { name: "asset_type", ddl: "ENUM('native', 'token') NOT NULL DEFAULT 'native'" },
  { name: "contract_address", ddl: "VARCHAR(128) NULL" },
  { name: "symbol", ddl: "VARCHAR(50) NOT NULL DEFAULT ''" },
  { name: "decimals", ddl: "INT NULL DEFAULT 18" },
  { name: "limit_value", ddl: "DECIMAL(65, 18) NOT NULL DEFAULT 0" },
  { name: "checker_key", ddl: "VARCHAR(40) NULL" },
  { name: "cycle_ms", ddl: "INT NOT NULL DEFAULT 300000" },
  { name: "is_active", ddl: "TINYINT(1) NOT NULL DEFAULT 1" },
  { name: "threshold", ddl: "DECIMAL(65, 18) NOT NULL DEFAULT 0" },
  { name: "poll_interval_ms", ddl: "INT NOT NULL DEFAULT 300000" },
  { name: "enabled", ddl: "TINYINT(1) NOT NULL DEFAULT 1" },
  { name: "created_at", ddl: "TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP" },
];

async function getExistingMonitorColumns(tableName: string): Promise<Set<string>> {
  const existing = await query<Array<{ COLUMN_NAME: string }>>(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [tableName],
  );
  return new Set(existing.map((row) => row.COLUMN_NAME));
}

async function ensureMonitorTableColumns(tableName: string) {
  const existingSet = await getExistingMonitorColumns(tableName);
  if (existingSet.size === 0) return;

  for (const column of MONITOR_COLUMNS) {
    if (!existingSet.has(column.name)) {
      await query(`ALTER TABLE \`${tableName}\` ADD COLUMN \`${column.name}\` ${column.ddl}`);
    }
  }
}

async function normalizeMonitorAssetColumn(tableName: string) {
  const existingSet = await getExistingMonitorColumns(tableName);
  const hasAsset = existingSet.has("asset");
  const hasAssetType = existingSet.has("asset_type");

  if (hasAsset && !hasAssetType) {
    await query(
      `ALTER TABLE \`${tableName}\`
       CHANGE COLUMN \`asset\` \`asset_type\` ENUM('native', 'token') NOT NULL DEFAULT 'native'`,
    );
    return;
  }

  if (hasAsset && hasAssetType) {
    await query(
      `UPDATE \`${tableName}\`
       SET asset_type = asset
       WHERE asset IS NOT NULL AND (asset_type IS NULL OR asset_type = '')`,
    );
    await query(`ALTER TABLE \`${tableName}\` DROP COLUMN \`asset\``);
  }
}

async function syncMonitorLegacyColumns(tableName: string) {
  const existingSet = await getExistingMonitorColumns(tableName);

  if (existingSet.has("threshold") && existingSet.has("limit_value")) {
    await query(
      `UPDATE \`${tableName}\`
       SET threshold = limit_value
       WHERE (threshold IS NULL OR threshold = 0) AND limit_value IS NOT NULL AND limit_value > 0`,
    );
    await query(
      `UPDATE \`${tableName}\`
       SET limit_value = threshold
       WHERE (limit_value IS NULL OR limit_value = 0) AND threshold IS NOT NULL AND threshold > 0`,
    );
  }

  if (existingSet.has("poll_interval_ms") && existingSet.has("cycle_ms")) {
    await query(
      `UPDATE \`${tableName}\`
       SET poll_interval_ms = cycle_ms
       WHERE (poll_interval_ms IS NULL OR poll_interval_ms = 0) AND cycle_ms IS NOT NULL`,
    );
    await query(
      `UPDATE \`${tableName}\`
       SET cycle_ms = poll_interval_ms
       WHERE (cycle_ms IS NULL OR cycle_ms = 0) AND poll_interval_ms IS NOT NULL`,
    );
  }

  if (existingSet.has("enabled") && existingSet.has("is_active")) {
    await query(
      `UPDATE \`${tableName}\`
       SET enabled = is_active
       WHERE enabled IS NULL`,
    );
    await query(
      `UPDATE \`${tableName}\`
       SET is_active = enabled
       WHERE is_active IS NULL`,
    );
  }

  if (existingSet.has("symbol")) {
    await query(
      `ALTER TABLE \`${tableName}\`
       MODIFY COLUMN \`symbol\` VARCHAR(50) NOT NULL DEFAULT ''`,
    );
  }
}

/** Create BalanceGuard monitors table if it does not exist (safe to call repeatedly). */
export async function ensureBalanceGuardSchema() {
  if (ensured) return;
  loadMonorepoEnv();

  const monitors = getMonitorsTableName();
  await query(`
    CREATE TABLE IF NOT EXISTS \`${monitors}\` (
      id INT AUTO_INCREMENT PRIMARY KEY,
      label VARCHAR(80) NOT NULL,
      network VARCHAR(20) NOT NULL,
      address TEXT NOT NULL,
      asset_type ENUM('native', 'token') NOT NULL DEFAULT 'native',
      contract_address VARCHAR(128) NULL,
      decimals INT NULL DEFAULT 18,
      limit_value DECIMAL(65, 18) NOT NULL DEFAULT 0,
      checker_key VARCHAR(40) NULL,
      cycle_ms INT NOT NULL DEFAULT 300000,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      symbol VARCHAR(50) NOT NULL DEFAULT '',
      threshold DECIMAL(65, 18) NOT NULL DEFAULT 0,
      poll_interval_ms INT NOT NULL DEFAULT 300000,
      enabled TINYINT(1) NOT NULL DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_network_enabled (network, enabled),
      INDEX idx_network_active (network, is_active)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await ensureMonitorTableColumns(monitors);
  await normalizeMonitorAssetColumn(monitors);
  await syncMonitorLegacyColumns(monitors);
  resetMonitorColumnCache();

  ensured = true;
}
