import mysql from "mysql2/promise";
import { loadMonorepoEnv } from "@/modules/transacteller/server/env.server";

/**
 * Single shared pool for modules that use root DB_* (auth, transacteller, balanceguard).
 * Survives Vite HMR via globalThis so we do not leak pools on every reload.
 */
const GLOBAL_KEY = "__op_tools_web_main_mysql_pool__";

type GlobalPool = typeof globalThis & {
  [GLOBAL_KEY]?: mysql.Pool;
};

export function getMainDbPool(): mysql.Pool {
  const g = globalThis as GlobalPool;
  if (g[GLOBAL_KEY]) return g[GLOBAL_KEY]!;

  loadMonorepoEnv();

  g[GLOBAL_KEY] = mysql.createPool({
    host: process.env.DB_HOST?.trim() || "127.0.0.1",
    user: process.env.DB_USER ?? "root",
    password: process.env.DB_PASSWORD ?? "",
    database: process.env.DB_NAME?.trim() || "trondatabase",
    port: Number(process.env.DB_PORT ?? 3306),
    waitForConnections: true,
    // Keep tiny — remote MySQL max_connections is shared with usdt-toman + other tools.
    connectionLimit: Number(process.env.DB_POOL_LIMIT ?? 2),
    maxIdle: Number(process.env.DB_POOL_MAX_IDLE ?? 1),
    idleTimeout: Number(process.env.DB_POOL_IDLE_MS ?? 10_000),
    queueLimit: 50,
    connectTimeout: 15_000,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10_000,
  });

  return g[GLOBAL_KEY]!;
}

export function resetMainDbPool() {
  const g = globalThis as GlobalPool;
  if (g[GLOBAL_KEY]) {
    void g[GLOBAL_KEY]!.end().catch(() => undefined);
    g[GLOBAL_KEY] = undefined;
  }
}
