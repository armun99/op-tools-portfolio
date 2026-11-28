import { getMonitorsTableName, query } from "./db.server";
import { loadMonorepoEnv } from "./env.server";

let columnCache: Set<string> | null = null;

export type MonitorWriteData = {
  label: string;
  network: string;
  address: string;
  assetType: string;
  contractAddress: string | null;
  symbol: string;
  decimals: number;
  threshold: string;
  pollIntervalMs: number;
  enabled: boolean;
};

export async function getMonitorTableColumns(): Promise<Set<string>> {
  if (columnCache) return columnCache;

  loadMonorepoEnv();
  const tableName = getMonitorsTableName();
  const rows = await query<Array<{ COLUMN_NAME: string }>>(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [tableName],
  );

  columnCache = new Set(rows.map((row) => row.COLUMN_NAME));
  return columnCache;
}

export function resetMonitorColumnCache() {
  columnCache = null;
}

function pickExpr(columns: Set<string>, aliases: string[], fallback: string, outputName: string): string {
  const present = aliases.filter((name) => columns.has(name));
  if (present.length === 0) return `${fallback} AS ${outputName}`;
  if (present.length === 1) {
    return present[0] === outputName ? present[0] : `${present[0]} AS ${outputName}`;
  }
  return `COALESCE(${present.join(", ")}) AS ${outputName}`;
}

export async function monitorAssetTypeSelectSql(): Promise<string> {
  const columns = await getMonitorTableColumns();
  return pickExpr(columns, ["asset_type", "asset"], "'native'", "asset_type");
}

export async function monitorSelectSql(): Promise<string> {
  const columns = await getMonitorTableColumns();

  const parts = [
    "id",
    "label",
    "network",
    "address",
    await monitorAssetTypeSelectSql(),
    columns.has("contract_address") ? "contract_address" : "NULL AS contract_address",
    pickExpr(columns, ["symbol"], "network", "symbol"),
    pickExpr(columns, ["decimals"], "18", "decimals"),
    pickExpr(columns, ["threshold", "limit_value"], "0", "threshold"),
    pickExpr(columns, ["poll_interval_ms", "cycle_ms"], "300000", "poll_interval_ms"),
    pickExpr(columns, ["enabled", "is_active"], "1", "enabled"),
  ];

  return parts.join(", ");
}

export async function monitorEnabledWhereSql(): Promise<string> {
  const columns = await getMonitorTableColumns();
  if (columns.has("enabled") && columns.has("is_active")) {
    return "COALESCE(enabled, is_active) = 1";
  }
  if (columns.has("enabled")) return "enabled = 1";
  if (columns.has("is_active")) return "is_active = 1";
  return "1 = 1";
}

/** Map canonical app fields to every matching physical column in the table. */
export async function buildMonitorWritePayload(data: MonitorWriteData): Promise<{
  columns: string[];
  values: unknown[];
}> {
  const columns = await getMonitorTableColumns();
  const fieldMap: Record<string, unknown> = {
    label: data.label,
    network: data.network,
    address: data.address,
    asset_type: data.assetType,
    asset: data.assetType,
    contract_address: data.contractAddress,
    symbol: data.symbol,
    decimals: data.decimals,
    threshold: data.threshold,
    limit_value: data.threshold,
    poll_interval_ms: data.pollIntervalMs,
    cycle_ms: data.pollIntervalMs,
    enabled: data.enabled ? 1 : 0,
    is_active: data.enabled ? 1 : 0,
  };

  const writeColumns: string[] = [];
  const values: unknown[] = [];

  for (const [column, value] of Object.entries(fieldMap)) {
    if (columns.has(column) && !writeColumns.includes(column)) {
      writeColumns.push(column);
      values.push(value);
    }
  }

  return { columns: writeColumns, values };
}

export async function buildMonitorUpdatePayload(data: MonitorWriteData): Promise<{
  assignments: string[];
  values: unknown[];
}> {
  const { columns, values } = await buildMonitorWritePayload(data);
  return {
    assignments: columns.map((column) => `\`${column}\` = ?`),
    values,
  };
}
