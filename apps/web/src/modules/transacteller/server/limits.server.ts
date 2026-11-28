import type { ResultSetHeader } from "mysql2/promise";
import { type TransferLimitRow } from "../constants";
import { getLimitsTableName, query } from "./db.server";
import { loadMonorepoEnv } from "./env.server";

function parseLimitValue(value: number | string): number {
  const num = typeof value === "number" ? value : Number(String(value).trim().replace(/,/g, ""));
  if (!Number.isFinite(num) || num <= 0) {
    throw new Error("Limit value must be a positive number");
  }
  return num;
}

function toPublicRow(row: { symbol: string; limit_value: string | number }): TransferLimitRow {
  return {
    symbol: row.symbol,
    limitValue: String(row.limit_value),
  };
}

export async function listTransferLimits(): Promise<TransferLimitRow[]> {
  loadMonorepoEnv();
  const tbl = getLimitsTableName();
  const rows = await query<Array<{ symbol: string; limit_value: string | number }>>(
    `SELECT symbol, limit_value FROM \`${tbl}\` ORDER BY symbol`,
  );
  return rows.map(toPublicRow);
}

export async function addTransferLimit(symbol: string, limitValue: number | string) {
  loadMonorepoEnv();
  const sym = symbol.trim().toUpperCase();
  if (!sym) throw new Error("Symbol cannot be empty");
  if (sym.length > 50) throw new Error("Symbol is too long");

  const limit = parseLimitValue(limitValue);
  const tbl = getLimitsTableName();

  try {
    await query<ResultSetHeader>(
      `INSERT INTO \`${tbl}\` (symbol, limit_value) VALUES (?, ?)`,
      [sym, limit],
    );
    return toPublicRow({ symbol: sym, limit_value: limit });
  } catch (err: unknown) {
    const code = (err as { code?: string }).code;
    if (code === "ER_DUP_ENTRY") {
      throw new Error("This symbol already exists");
    }
    throw err;
  }
}

export async function updateTransferLimitBySymbol(symbol: string, limitValue: number | string) {
  loadMonorepoEnv();
  const sym = symbol.trim().toUpperCase();
  if (!sym) throw new Error("Invalid symbol");

  const limit = parseLimitValue(limitValue);
  const tbl = getLimitsTableName();
  const result = await query<ResultSetHeader>(
    `UPDATE \`${tbl}\` SET limit_value = ? WHERE symbol = ?`,
    [limit, sym],
  );

  if (result.affectedRows === 0) {
    throw new Error("Limit not found");
  }

  return toPublicRow({ symbol: sym, limit_value: limit });
}

export async function removeTransferLimitBySymbol(symbol: string) {
  loadMonorepoEnv();
  const sym = symbol.trim().toUpperCase();
  if (!sym) throw new Error("Invalid symbol");

  const tbl = getLimitsTableName();
  const result = await query<ResultSetHeader>(`DELETE FROM \`${tbl}\` WHERE symbol = ?`, [sym]);

  if (result.affectedRows === 0) {
    throw new Error("Limit not found");
  }

  return { symbol: sym };
}
