import { loadMonorepoEnv } from "@/modules/transacteller/server/env.server";
import mysql from "mysql2/promise";

let pool: mysql.Pool | undefined;

function buildMysqlSslOption(): false | { rejectUnauthorized: boolean } {
  if (process.env.EXDIFF_DB_SSL !== "true") {
    return false;
  }
  const rejectUnauthorized = process.env.EXDIFF_DB_SSL_REJECT_UNAUTHORIZED !== "false";
  return { rejectUnauthorized };
}

function exdiffEnv(name: string, fallback: string): string | undefined {
  const value = process.env[name]?.trim();
  if (value) return value;
  return process.env[fallback]?.trim() || undefined;
}

function exdiffDbConfig() {
  loadMonorepoEnv();

  const host = exdiffEnv("EXDIFF_DB_HOST", "DB_HOST");
  const database = exdiffEnv("EXDIFF_DB_NAME", "DB_NAME");
  const user = exdiffEnv("EXDIFF_DB_USER", "DB_USER");
  const password = process.env.EXDIFF_DB_PASSWORD ?? process.env.DB_PASSWORD;

  if (!host || !database || !user) {
    throw new Error(
      "exdiffWatcher database is not configured. Set EXDIFF_DB_HOST, EXDIFF_DB_USER, and EXDIFF_DB_NAME in .env (or use DB_* for the same MySQL server).",
    );
  }

  return {
    host,
    user,
    password: password ?? "",
    database,
    port: Number(process.env.EXDIFF_DB_PORT ?? process.env.DB_PORT ?? 3306),
    connectTimeout: Number(process.env.EXDIFF_DB_CONNECT_TIMEOUT_MS ?? 60_000),
    connectionLimit: Number(process.env.EXDIFF_DB_CONNECTION_LIMIT ?? 1),
    maxIdle: Number(process.env.EXDIFF_DB_MAX_IDLE ?? 1),
    idleTimeout: Number(process.env.EXDIFF_DB_IDLE_MS ?? 10_000),
    queueLimit: 50,
    ssl: buildMysqlSslOption(),
    charset: "utf8mb4" as const,
    enableKeepAlive: process.env.EXDIFF_DB_ENABLE_KEEPALIVE !== "false",
    keepAliveInitialDelay: Number(process.env.EXDIFF_DB_KEEPALIVE_INITIAL_DELAY_MS ?? 10_000),
  };
}

export function getSourcesTableName() {
  loadMonorepoEnv();
  return process.env.EXDIFF_SOURCES_TABLE ?? "sources";
}

export function getExcludedSymbolsTableName() {
  loadMonorepoEnv();
  return process.env.EXDIFF_EXCLUDED_SYMBOLS_TABLE ?? "exchange_excluded_symbols";
}

/** Legacy Transacteller monitoring addresses on the ExDiff server (trondatabase.transacteller_addresses) */
export function getLegacyTransactellerMonitoringTableName() {
  loadMonorepoEnv();
  return process.env.LEGACY_TRANSACTELLER_MONITORING_TABLE?.trim() || "transacteller_addresses";
}

export function getPool() {
  if (pool) return pool;
  // Survive Vite HMR
  const g = globalThis as typeof globalThis & { __op_tools_exdiff_mysql_pool__?: mysql.Pool };
  if (g.__op_tools_exdiff_mysql_pool__) {
    pool = g.__op_tools_exdiff_mysql_pool__;
    return pool;
  }
  pool = mysql.createPool(exdiffDbConfig());
  g.__op_tools_exdiff_mysql_pool__ = pool;
  return pool;
}

export function resetPool() {
  if (pool) {
    void pool.end().catch(() => undefined);
    pool = undefined;
  }
  const g = globalThis as typeof globalThis & { __op_tools_exdiff_mysql_pool__?: mysql.Pool };
  g.__op_tools_exdiff_mysql_pool__ = undefined;
}

export function formatDbError(err: unknown): Error {
  const code = (err as { code?: string })?.code;
  const message = (err as { message?: string })?.message ?? String(err);

  if (code === "ECONNRESET" || code === "ECONNREFUSED" || code === "ETIMEDOUT") {
    return new Error(
      `Could not connect to exdiffWatcher database (${code}). Check EXDIFF_DB_* in .env.`,
    );
  }
  if (code === "ER_ACCESS_DENIED_ERROR") {
    return new Error("Invalid exdiffWatcher database username or password.");
  }
  if (code === "ER_BAD_DB_ERROR") {
    return new Error("Invalid exdiffWatcher database name (EXDIFF_DB_NAME).");
  }

  return err instanceof Error ? err : new Error(message);
}

export async function query<T = mysql.RowDataPacket[]>(
  sql: string,
  params: unknown[] = [],
): Promise<T> {
  try {
    const [rows] = await getPool().query(sql, params);
    return rows as T;
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === "ECONNRESET" || code === "PROTOCOL_CONNECTION_LOST") {
      resetPool();
    }
    throw formatDbError(err);
  }
}
