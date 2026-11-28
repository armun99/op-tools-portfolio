import mysql from "mysql2/promise";
import { loadMonorepoEnv } from "./env.server";
import { getMainDbPool, resetMainDbPool } from "@/server/mysql-pool.server";

function getTableName(envKey: string, fallback: string) {
  loadMonorepoEnv();
  const aliases: Record<string, string> = {
    TransactellerAddresses: "transacteller_addresses",
    addressbook: "transacteller_addressbook",
    transactellerlimits: "transacteller_limits",
  };
  const value = process.env[envKey];
  if (!value) return fallback;
  return aliases[value] ?? value;
}

export function getMonitoringTableName() {
  const useTest = process.env.USE_TEST_ADDRESS_TABLES === "true";
  return getTableName(
    "ADDRESS_MONITORING_TABLE",
    useTest ? "transacteller_addresses_test" : "transacteller_addresses",
  );
}

export function getSpecialMonitorsTableName() {
  const useTest = process.env.USE_TEST_ADDRESS_TABLES === "true";
  return getTableName(
    "SPECIAL_MONITORS_TABLE",
    useTest ? "transacteller_special_monitors_test" : "transacteller_special_monitors",
  );
}

export function getLimitsTableName() {
  return getTableName("TRANSFER_LIMITS_TABLE", "transacteller_limits");
}

export function getAddressBookTableName() {
  const useTest = process.env.USE_TEST_ADDRESS_TABLES === "true";
  return getTableName(
    "ADDRESS_BOOK_TABLE",
    useTest ? "transacteller_addressbook_test" : "transacteller_addressbook",
  );
}

export function resetPool() {
  resetMainDbPool();
}

function formatDbError(err: unknown): Error {
  const code = (err as { code?: string })?.code;
  const message = (err as { message?: string })?.message ?? String(err);

  if (code === "ECONNRESET" || code === "ECONNREFUSED" || code === "ETIMEDOUT") {
    return new Error(
      `Database connection failed (${code}). Check DB_HOST and DB_PASSWORD in .env.`,
    );
  }
  if (code === "ER_ACCESS_DENIED_ERROR") {
    return new Error("Invalid database credentials (DB_USER / DB_PASSWORD).");
  }
  if (code === "ER_BAD_DB_ERROR") {
    return new Error("Invalid database name (DB_NAME).");
  }
  if (code === "ER_BAD_FIELD_ERROR" && message.includes("label")) {
    return new Error(
      'Missing "label" column on transacteller_addresses. Add it in phpMyAdmin or reload the page to auto-migrate.',
    );
  }

  return err instanceof Error ? err : new Error(message);
}

export function getPool() {
  return getMainDbPool();
}

export async function query<T = mysql.RowDataPacket[]>(
  sql: string,
  params: unknown[] = [],
  attempt = 0,
): Promise<T> {
  try {
    const [rows] = await getPool().query(sql, params);
    return rows as T;
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (
      attempt === 0 &&
      (code === "ECONNRESET" || code === "PROTOCOL_CONNECTION_LOST" || code === "ETIMEDOUT")
    ) {
      resetPool();
      return query<T>(sql, params, 1);
    }
    throw formatDbError(err);
  }
}
