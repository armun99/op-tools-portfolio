import mysql from "mysql2/promise";
import { loadMonorepoEnv } from "./env.server";
import { getMainDbPool, resetMainDbPool } from "@/server/mysql-pool.server";

export function getMonitorsTableName() {
  loadMonorepoEnv();
  return process.env.BALANCEGUARD_MONITORS_TABLE ?? "balanceguard_monitors";
}

export function getPool() {
  return getMainDbPool();
}

export function resetPool() {
  resetMainDbPool();
}

export function formatDbError(err: unknown): Error {
  const code = (err as { code?: string })?.code;
  const message = (err as { message?: string })?.message ?? String(err);

  if (code === "ECONNRESET" || code === "ECONNREFUSED" || code === "ETIMEDOUT") {
    return new Error(
      `Database connection failed (${code}). Check DB_HOST and DB_PASSWORD in the project root .env.`,
    );
  }
  if (code === "ER_ACCESS_DENIED_ERROR") {
    return new Error("Invalid database username or password (DB_USER / DB_PASSWORD).");
  }
  if (code === "ER_BAD_DB_ERROR") {
    return new Error("Invalid database name (DB_NAME).");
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
