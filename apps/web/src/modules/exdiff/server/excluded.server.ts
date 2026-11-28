import type { RowDataPacket } from "mysql2";
import { getExcludedSymbolsTableName, query } from "./db.server";

interface ExcludedRow extends RowDataPacket {
  id: number;
  exchange: string;
  symbol: string;
  created_at: Date;
}

export async function ensureExcludedSchema() {
  const table = getExcludedSymbolsTableName();
  await query(`
    CREATE TABLE IF NOT EXISTS \`${table}\` (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      exchange VARCHAR(32) NOT NULL,
      symbol VARCHAR(64) NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uk_exchange_symbol (exchange, symbol),
      KEY idx_exchange (exchange)
    )
  `);
}

function mapRow(row: ExcludedRow) {
  return {
    id: row.id,
    exchange: row.exchange,
    symbol: row.symbol,
    created_at: new Date(row.created_at).toISOString(),
  };
}

export async function listExcludedSymbols(exchange?: string) {
  await ensureExcludedSchema();
  const table = getExcludedSymbolsTableName();

  const rows = exchange
    ? await query<ExcludedRow[]>(
        `SELECT * FROM \`${table}\` WHERE exchange = ? ORDER BY symbol ASC`,
        [exchange.trim().toLowerCase()],
      )
    : await query<ExcludedRow[]>(
        `SELECT * FROM \`${table}\` ORDER BY exchange ASC, symbol ASC`,
      );

  return rows.map(mapRow);
}

export async function addExcludedSymbol(exchange: string, symbol: string) {
  await ensureExcludedSchema();
  const table = getExcludedSymbolsTableName();
  const normalizedExchange = exchange.trim().toLowerCase();
  const normalizedSymbol = symbol.trim().toUpperCase();

  if (!normalizedSymbol) {
    throw new Error("Symbol is required.");
  }

  try {
    await query(
      `INSERT INTO \`${table}\` (exchange, symbol) VALUES (?, ?)`,
      [normalizedExchange, normalizedSymbol],
    );
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === "ER_DUP_ENTRY") {
      throw new Error(`This symbol is already excluded for ${normalizedExchange}.`);
    }
    throw err;
  }

  const rows = await query<ExcludedRow[]>(
    `SELECT * FROM \`${table}\` WHERE exchange = ? AND symbol = ? LIMIT 1`,
    [normalizedExchange, normalizedSymbol],
  );
  if (!rows[0]) throw new Error("Failed to add excluded symbol.");
  return mapRow(rows[0]);
}

export async function deleteExcludedSymbol(id: number) {
  await ensureExcludedSchema();
  const table = getExcludedSymbolsTableName();

  const rows = await query<ExcludedRow[]>(
    `SELECT * FROM \`${table}\` WHERE id = ? LIMIT 1`,
    [id],
  );
  if (!rows[0]) throw new Error("Record not found.");

  await query(`DELETE FROM \`${table}\` WHERE id = ?`, [id]);
  return { ok: true };
}
