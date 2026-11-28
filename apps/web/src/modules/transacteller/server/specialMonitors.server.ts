import { decryptAddress, encryptAddress } from "@op-tools/shared-crypto";
import type { ResultSetHeader } from "mysql2/promise";
import { maskAddress } from "../constants";
import {
  CATEGORY_NETWORK,
  SPECIAL_MONITOR_CATEGORIES,
  type SpecialMonitorCategory,
  type SpecialMonitorRow,
} from "../special-monitor-constants";
import { getSpecialMonitorsTableName, query } from "./db.server";
import { loadMonorepoEnv } from "./env.server";

export type { SpecialMonitorRow, SpecialMonitorCategory };

function table() {
  return getSpecialMonitorsTableName();
}

function toPublicRow(row: {
  id: number;
  address: string;
  category: string;
  network: string;
  label: string | null;
  cycle_ms: number;
  cycle_ms_2: number | null;
  enabled: number;
}, plainAddress: string): SpecialMonitorRow {
  return {
    id: row.id,
    address: maskAddress(plainAddress),
    category: row.category as SpecialMonitorCategory,
    network: row.network,
    label: row.label,
    cycleMs: row.cycle_ms,
    cycleMs2: row.cycle_ms_2,
    enabled: Boolean(row.enabled),
  };
}

function decryptRow(
  row: {
    id: number;
    address: string;
    category: string;
    network: string;
    label: string | null;
    cycle_ms: number;
    cycle_ms_2: number | null;
    enabled: number;
  },
): SpecialMonitorRow | null {
  try {
    loadMonorepoEnv();
    const plain = decryptAddress(row.address);
    return toPublicRow(row, plain);
  } catch {
    return null;
  }
}

export async function listSpecialMonitors(category?: string): Promise<SpecialMonitorRow[]> {
  loadMonorepoEnv();
  const tbl = table();
  const rows = category
    ? await query<
        Array<{
          id: number;
          address: string;
          category: string;
          network: string;
          label: string | null;
          cycle_ms: number;
          cycle_ms_2: number | null;
          enabled: number;
        }>
      >(
        `SELECT id, address, category, network, label, cycle_ms, cycle_ms_2, enabled
         FROM \`${tbl}\` WHERE category = ? ORDER BY id DESC`,
        [category],
      )
    : await query<
        Array<{
          id: number;
          address: string;
          category: string;
          network: string;
          label: string | null;
          cycle_ms: number;
          cycle_ms_2: number | null;
          enabled: number;
        }>
      >(
        `SELECT id, address, category, network, label, cycle_ms, cycle_ms_2, enabled
         FROM \`${tbl}\` ORDER BY category, id DESC`,
      );

  return rows.map(decryptRow).filter((r): r is SpecialMonitorRow => r !== null);
}

export async function addSpecialMonitor(input: {
  address: string;
  category: SpecialMonitorCategory;
  label?: string | null;
  cycleMs: number;
  cycleMs2?: number | null;
}) {
  loadMonorepoEnv();
  const trimmed = input.address.trim();
  if (!trimmed) throw new Error("Address cannot be empty");

  if (!SPECIAL_MONITOR_CATEGORIES.includes(input.category)) {
    throw new Error("Invalid category");
  }

  const network = CATEGORY_NETWORK[input.category];

  if (input.category === "xrp" && !input.label?.trim()) {
    throw new Error("Label is required for XRP");
  }

  if (input.category === "trx_withdrawal_fee" && input.cycleMs2 == null) {
    throw new Error("Second cycle is required for CLCT TRX");
  }

  if (!Number.isInteger(input.cycleMs) || input.cycleMs <= 0) {
    throw new Error("Invalid cycle");
  }

  const encrypted = encryptAddress(trimmed, network);
  const tbl = table();

  const result = await query<ResultSetHeader>(
    `INSERT INTO \`${tbl}\`
     (address, category, network, label, cycle_ms, cycle_ms_2, enabled)
     VALUES (?, ?, ?, ?, ?, ?, 1)`,
    [
      encrypted,
      input.category,
      network,
      input.label?.trim() || null,
      input.cycleMs,
      input.cycleMs2 ?? null,
    ],
  );

  return toPublicRow(
    {
      id: result.insertId,
      address: encrypted,
      category: input.category,
      network,
      label: input.label?.trim() || null,
      cycle_ms: input.cycleMs,
      cycle_ms_2: input.cycleMs2 ?? null,
      enabled: 1,
    },
    trimmed,
  );
}

export async function removeSpecialMonitorById(id: number) {
  loadMonorepoEnv();
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("Invalid id");
  }

  const tbl = table();
  const result = await query<ResultSetHeader>(`DELETE FROM \`${tbl}\` WHERE id = ?`, [id]);

  if (result.affectedRows === 0) {
    throw new Error("Record not found");
  }

  return { id };
}

export async function updateSpecialMonitorAddressById(id: number, address: string) {
  loadMonorepoEnv();
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("Invalid id");
  }

  const trimmed = address.trim();
  if (!trimmed) throw new Error("Address cannot be empty");

  const tbl = table();
  const rows = await query<
    Array<{
      category: string;
      network: string;
      label: string | null;
      cycle_ms: number;
      cycle_ms_2: number | null;
      enabled: number;
    }>
  >(
    `SELECT category, network, label, cycle_ms, cycle_ms_2, enabled
     FROM \`${tbl}\` WHERE id = ?`,
    [id],
  );

  if (rows.length === 0) {
    throw new Error("Record not found");
  }

  const row = rows[0];
  const encrypted = encryptAddress(trimmed, row.network);

  const result = await query<ResultSetHeader>(
    `UPDATE \`${tbl}\` SET address = ? WHERE id = ?`,
    [encrypted, id],
  );

  if (result.affectedRows === 0) {
    throw new Error("Record not found");
  }

  return toPublicRow(
    {
      id,
      address: encrypted,
      category: row.category,
      network: row.network,
      label: row.label,
      cycle_ms: row.cycle_ms,
      cycle_ms_2: row.cycle_ms_2,
      enabled: row.enabled,
    },
    trimmed,
  );
}
