import { decryptAddress } from "@op-tools/shared-crypto";
import { loadMonorepoEnv } from "./env.server";
import { getMonitoringTableName, query } from "./db.server";
import {
  CHECKER_LABELS,
  displayMonitorNetwork,
  type MonitorHealthRow,
  type MonitorHealthStatus,
} from "../monitor-health-constants";
import { maskAddress } from "../constants";

const HEALTH_TABLE =
  process.env.TRANSACTELLER_MONITOR_HEALTH_TABLE?.trim() ||
  "transacteller_monitor_health";

let tableReady = false;

const STALE_MS = Number(process.env.TRANSACTELLER_HEALTH_STALE_MS || 600_000);

async function ensureMonitorHealthTable() {
  if (tableReady) return;

  await query(`
    CREATE TABLE IF NOT EXISTS \`${HEALTH_TABLE}\` (
      id INT AUTO_INCREMENT PRIMARY KEY,
      address_id INT NOT NULL,
      network VARCHAR(50) NOT NULL,
      checker VARCHAR(64) NOT NULL,
      last_success_at DATETIME NULL,
      last_error_at DATETIME NULL,
      last_error_message VARCHAR(512) NULL,
      consecutive_failures INT NOT NULL DEFAULT 0,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uk_address_checker (address_id, checker),
      INDEX idx_network (network),
      INDEX idx_failures (consecutive_failures),
      INDEX idx_last_success (last_success_at)
    )
  `);

  tableReady = true;
}

async function monitorTableHasLabelColumn(): Promise<boolean> {
  const tbl = getMonitoringTableName();
  const rows = await query<Array<{ COLUMN_NAME: string }>>(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = 'label'`,
    [tbl],
  );
  return rows.length > 0;
}

function computeStatus(row: {
  consecutive_failures: number;
  last_success_at: Date | string | null;
  last_error_at: Date | string | null;
}): MonitorHealthStatus {
  if (row.consecutive_failures >= 3) return "error";
  if (row.consecutive_failures > 0) return "warning";

  if (!row.last_success_at) {
    return row.last_error_at ? "error" : "unknown";
  }

  const lastSuccess = new Date(row.last_success_at).getTime();
  if (Number.isFinite(lastSuccess) && Date.now() - lastSuccess > STALE_MS) {
    return "warning";
  }

  return "ok";
}

function formatDate(value: Date | string | null): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export async function listMonitorHealthRows(): Promise<MonitorHealthRow[]> {
  loadMonorepoEnv();
  await ensureMonitorHealthTable();

  const addressTable = getMonitoringTableName();
  const hasLabel = await monitorTableHasLabelColumn();
  const labelSelect = hasLabel ? "a.label" : "'' AS label";

  const healthRows = await query<
    Array<{
      address_id: number;
      network: string;
      checker: string;
      consecutive_failures: number;
      last_success_at: Date | string | null;
      last_error_at: Date | string | null;
      last_error_message: string | null;
      encrypted_address: string;
      address_label: string;
    }>
  >(
    `SELECT
       h.address_id,
       h.network,
       h.checker,
       h.consecutive_failures,
       h.last_success_at,
       h.last_error_at,
       h.last_error_message,
       a.address AS encrypted_address,
       ${labelSelect} AS address_label
     FROM \`${HEALTH_TABLE}\` h
     INNER JOIN \`${addressTable}\` a ON a.id = h.address_id
     ORDER BY h.consecutive_failures DESC, h.last_success_at ASC, h.network, h.checker`,
  );

  const results: MonitorHealthRow[] = [];

  for (const row of healthRows) {
    // Legacy FTM checker — replaced by sonic (same chain)
    if (row.checker === "ftm") continue;

    let maskedAddress = "—";
    try {
      const plain = decryptAddress(row.encrypted_address);
      maskedAddress = maskAddress(plain);
    } catch {
      maskedAddress = "(decrypt failed)";
    }

    results.push({
      addressId: row.address_id,
      network: displayMonitorNetwork(row.network),
      checker: row.checker,
      checkerLabel: CHECKER_LABELS[row.checker] ?? row.checker,
      addressLabel: row.address_label?.trim() || "",
      maskedAddress,
      status: computeStatus(row),
      consecutiveFailures: row.consecutive_failures,
      lastSuccessAt: formatDate(row.last_success_at),
      lastErrorAt: formatDate(row.last_error_at),
      lastErrorMessage: row.last_error_message,
    });
  }

  return results;
}

export async function listUncoveredMonitoringAddresses(): Promise<
  Array<{ addressId: number; network: string; addressLabel: string; maskedAddress: string }>
> {
  loadMonorepoEnv();
  await ensureMonitorHealthTable();

  const addressTable = getMonitoringTableName();
  const hasLabel = await monitorTableHasLabelColumn();
  const labelSelect = hasLabel ? "a.label" : "'' AS label";

  const rows = await query<
    Array<{
      id: number;
      network: string;
      address: string;
      address_label: string;
    }>
  >(
    `SELECT a.id, a.network, a.address, ${labelSelect} AS address_label
     FROM \`${addressTable}\` a
     LEFT JOIN \`${HEALTH_TABLE}\` h ON h.address_id = a.id
     WHERE h.id IS NULL
     ORDER BY a.network, a.id`,
  );

  return rows.map((row) => {
    try {
      const plain = decryptAddress(row.address);
      return {
        addressId: row.id,
        network: displayMonitorNetwork(row.network),
        addressLabel: row.address_label?.trim() || "",
        maskedAddress: maskAddress(plain),
      };
    } catch {
      return {
        addressId: row.id,
        network: displayMonitorNetwork(row.network),
        addressLabel: row.address_label?.trim() || "",
        maskedAddress: "(decrypt failed)",
      };
    }
  });
}
