import mysql from "mysql2/promise";
import { loadMonorepoEnv } from "@/modules/transacteller/server/env.server";
import { getMainDbPool, resetMainDbPool } from "@/server/mysql-pool.server";

export function getUsersTableName() {
  loadMonorepoEnv();
  return process.env.DASHBOARD_USERS_TABLE ?? "dashboard_users";
}

export function getPool() {
  return getMainDbPool();
}

export function resetPool() {
  resetMainDbPool();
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
    if (code === "ECONNRESET" || code === "PROTOCOL_CONNECTION_LOST" || code === "ETIMEDOUT") {
      resetPool();
    }
    throw err;
  }
}
