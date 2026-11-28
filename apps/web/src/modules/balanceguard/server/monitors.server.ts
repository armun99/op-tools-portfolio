import { decryptAddress, encryptAddress } from "@op-tools/shared-crypto";
import type { ResultSetHeader } from "mysql2/promise";
import {
  BALANCEGUARD_ASSET_TYPES,
  BALANCEGUARD_NETWORKS,
  NATIVE_DECIMALS,
  formatMonitorThreshold,
  maskAddress,
  type BalanceGuardAssetType,
  type BalanceGuardNetwork,
  type BalanceMonitorRow,
} from "../constants";
import { getMonitorsTableName, query } from "./db.server";
import { loadMonorepoEnv } from "./env.server";
import {
  buildMonitorUpdatePayload,
  buildMonitorWritePayload,
  monitorSelectSql,
  resetMonitorColumnCache,
  type MonitorWriteData,
} from "./monitorColumns.server";
import { ensureBalanceGuardSchema } from "./schema.server";

function table() {
  return getMonitorsTableName();
}

function assertNetwork(network: string): asserts network is BalanceGuardNetwork {
  if (!BALANCEGUARD_NETWORKS.includes(network as BalanceGuardNetwork)) {
    throw new Error("Invalid network");
  }
}

function assertAssetType(assetType: string): asserts assetType is BalanceGuardAssetType {
  if (!BALANCEGUARD_ASSET_TYPES.includes(assetType as BalanceGuardAssetType)) {
    throw new Error("Invalid asset type");
  }
}

type DbRow = {
  id: number;
  label: string;
  network: string;
  address: string;
  asset_type: string;
  contract_address: string | null;
  symbol: string;
  decimals: number;
  threshold: string;
  poll_interval_ms: number;
  enabled: number;
};

function toPublicRow(row: DbRow, plainAddress: string): BalanceMonitorRow {
  return {
    id: row.id,
    label: row.label,
    network: row.network,
    address: maskAddress(plainAddress),
    assetType: row.asset_type as BalanceGuardAssetType,
    contractAddress: row.contract_address ? maskAddress(row.contract_address, 6, 6) : null,
    symbol: row.symbol,
    decimals: Number(row.decimals ?? 18),
    threshold: formatMonitorThreshold(String(row.threshold)),
    pollIntervalMs: Number(row.poll_interval_ms ?? 300_000),
    enabled: Boolean(row.enabled),
  };
}

function decryptRow(row: DbRow): BalanceMonitorRow | null {
  try {
    loadMonorepoEnv();
    const plain = decryptAddress(row.address);
    return toPublicRow(row, plain);
  } catch {
    return null;
  }
}

function toWriteData(input: {
  label: string;
  network: string;
  address: string;
  assetType: BalanceGuardAssetType;
  contractAddress: string | null;
  symbol: string;
  decimals: number;
  threshold: string;
  pollIntervalMs: number;
  enabled: boolean;
}): MonitorWriteData {
  return {
    label: input.label,
    network: input.network,
    address: input.address,
    assetType: input.assetType,
    contractAddress: input.contractAddress,
    symbol: input.symbol,
    decimals: input.decimals,
    threshold: input.threshold,
    pollIntervalMs: input.pollIntervalMs,
    enabled: input.enabled,
  };
}

function validateMonitorInput(input: {
  label: string;
  address: string;
  symbol: string;
  threshold: string;
  decimals: number;
  pollIntervalMs: number;
  network: string;
  assetType: BalanceGuardAssetType;
  contractAddress: string | null;
}) {
  if (!input.label) throw new Error("Label is required");
  if (!input.address) throw new Error("Address is required");
  if (!input.symbol) throw new Error("Symbol is required");
  if (!input.threshold || Number.isNaN(Number(input.threshold))) throw new Error("Invalid threshold");
  if (!Number.isInteger(input.decimals) || input.decimals < 0 || input.decimals > 36) {
    throw new Error("Invalid decimals");
  }
  if (!Number.isInteger(input.pollIntervalMs) || input.pollIntervalMs < 60_000) {
    throw new Error("Poll interval must be at least 60 seconds");
  }

  assertNetwork(input.network);
  assertAssetType(input.assetType);

  if (input.assetType === "token" && !input.contractAddress) {
    throw new Error("Contract address is required for tokens");
  }
  if (input.assetType === "native" && input.contractAddress) {
    throw new Error("Contract address must be empty for native coins");
  }
}

export async function listMonitors(network?: string): Promise<BalanceMonitorRow[]> {
  loadMonorepoEnv();
  await ensureBalanceGuardSchema();
  resetMonitorColumnCache();
  const tbl = table();
  const selectSql = await monitorSelectSql();

  const rows = network
    ? await query<DbRow[]>(
        `SELECT ${selectSql} FROM \`${tbl}\` WHERE network = ? ORDER BY id DESC`,
        [network],
      )
    : await query<DbRow[]>(`SELECT ${selectSql} FROM \`${tbl}\` ORDER BY id DESC`);

  return rows.map(decryptRow).filter((r): r is BalanceMonitorRow => r !== null);
}

export async function addMonitor(input: {
  label: string;
  network: string;
  address: string;
  assetType: BalanceGuardAssetType;
  contractAddress?: string | null;
  symbol: string;
  decimals: number;
  threshold: string;
  pollIntervalMs?: number;
  enabled?: boolean;
}) {
  loadMonorepoEnv();
  await ensureBalanceGuardSchema();
  resetMonitorColumnCache();

  const label = input.label.trim();
  const address = input.address.trim();
  const symbol = input.symbol.trim().toUpperCase();
  const contractAddress = input.contractAddress?.trim() || null;
  const threshold = input.threshold.trim();
  const pollIntervalMs = input.pollIntervalMs ?? 300_000;
  const enabled = input.enabled ?? true;

  validateMonitorInput({
    label,
    address,
    symbol,
    threshold,
    decimals: input.decimals,
    pollIntervalMs,
    network: input.network,
    assetType: input.assetType,
    contractAddress,
  });

  let encrypted: string;
  try {
    encrypted = encryptAddress(address, input.network);
  } catch {
    throw new Error("ADDRESS_ENCRYPTION_KEY is not set in .env");
  }

  const writeData = toWriteData({
    label,
    network: input.network,
    address: encrypted,
    assetType: input.assetType,
    contractAddress,
    symbol,
    decimals: input.decimals,
    threshold,
    pollIntervalMs,
    enabled,
  });

  const tbl = table();
  const { columns, values } = await buildMonitorWritePayload(writeData);
  const placeholders = columns.map(() => "?").join(", ");
  const result = await query<ResultSetHeader>(
    `INSERT INTO \`${tbl}\` (${columns.map((c) => `\`${c}\``).join(", ")}) VALUES (${placeholders})`,
    values,
  );

  return toPublicRow(
    {
      id: result.insertId,
      label,
      network: input.network,
      address: encrypted,
      asset_type: input.assetType,
      contract_address: contractAddress,
      symbol,
      decimals: input.decimals,
      threshold,
      poll_interval_ms: pollIntervalMs,
      enabled: enabled ? 1 : 0,
    },
    address,
  );
}

export async function removeMonitorById(id: number) {
  loadMonorepoEnv();
  if (!Number.isInteger(id) || id <= 0) throw new Error("Invalid id");

  const tbl = table();
  const result = await query<ResultSetHeader>(`DELETE FROM \`${tbl}\` WHERE id = ?`, [id]);

  if (result.affectedRows === 0) throw new Error("Monitor not found");
  return { id };
}

export async function updateMonitorById(
  id: number,
  input: {
    label?: string;
    network?: string;
    address?: string;
    assetType?: BalanceGuardAssetType;
    contractAddress?: string | null;
    symbol?: string;
    decimals?: number;
    threshold?: string;
    pollIntervalMs?: number;
    enabled?: boolean;
  },
) {
  loadMonorepoEnv();
  resetMonitorColumnCache();
  if (!Number.isInteger(id) || id <= 0) throw new Error("Invalid id");

  const tbl = table();
  const selectSql = await monitorSelectSql();
  const rows = await query<DbRow[]>(`SELECT ${selectSql} FROM \`${tbl}\` WHERE id = ?`, [id]);

  if (rows.length === 0) throw new Error("Monitor not found");

  const current = rows[0];
  const network = input.network ?? current.network;
  const assetType = input.assetType ?? (current.asset_type as BalanceGuardAssetType);
  const label = input.label !== undefined ? input.label.trim() : current.label;
  const symbol =
    input.symbol !== undefined ? input.symbol.trim().toUpperCase() : current.symbol;
  const contractAddress =
    input.contractAddress !== undefined
      ? input.contractAddress?.trim() || null
      : current.contract_address;
  const threshold =
    input.threshold !== undefined ? input.threshold.trim() : String(current.threshold);
  const decimals = input.decimals ?? Number(current.decimals);
  const pollIntervalMs = input.pollIntervalMs ?? Number(current.poll_interval_ms);
  const enabled = input.enabled !== undefined ? input.enabled : Boolean(current.enabled);
  const plainAddress =
    input.address !== undefined ? input.address.trim() : decryptAddress(current.address);

  validateMonitorInput({
    label,
    address: plainAddress,
    symbol,
    threshold,
    decimals,
    pollIntervalMs,
    network,
    assetType,
    contractAddress,
  });

  let encrypted: string;
  try {
    encrypted = encryptAddress(plainAddress, network);
  } catch {
    throw new Error("ADDRESS_ENCRYPTION_KEY is not set in .env");
  }

  const writeData = toWriteData({
    label,
    network,
    address: encrypted,
    assetType,
    contractAddress,
    symbol,
    decimals,
    threshold,
    pollIntervalMs,
    enabled,
  });

  const { assignments, values } = await buildMonitorUpdatePayload(writeData);
  values.push(id);

  const result = await query<ResultSetHeader>(
    `UPDATE \`${tbl}\` SET ${assignments.join(", ")} WHERE id = ?`,
    values,
  );

  if (result.affectedRows === 0) throw new Error("Monitor not found");

  return toPublicRow(
    {
      id,
      label,
      network,
      address: encrypted,
      asset_type: assetType,
      contract_address: contractAddress,
      symbol,
      decimals,
      threshold,
      poll_interval_ms: pollIntervalMs,
      enabled: enabled ? 1 : 0,
    },
    plainAddress,
  );
}

export function defaultDecimalsForNetwork(network: BalanceGuardNetwork): number {
  return NATIVE_DECIMALS[network];
}
