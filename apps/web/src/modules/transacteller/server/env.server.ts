import dotenv from "dotenv";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function walkUpForEnv(startDir: string, maxDepth = 8): string | undefined {
  let dir = startDir;
  for (let i = 0; i < maxDepth; i++) {
    const candidate = path.join(dir, ".env");
    if (fs.existsSync(candidate)) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return undefined;
}

/** Monorepo root `.env` — shared by all apps and services */
export const ENV_PATH =
  walkUpForEnv(process.cwd()) ??
  walkUpForEnv(__dirname) ??
  path.resolve(process.cwd(), ".env");

let loaded = false;

export function loadMonorepoEnv() {
  if (loaded) return;

  // Merge monorepo .env — do not override vars already set (e.g. Docker inject).
  const result = dotenv.config({ path: ENV_PATH, override: false });
  if (result.error?.code !== "ENOENT") {
    console.warn("[env] dotenv:", result.error?.message ?? "loaded", ENV_PATH);
  }

  loaded = true;
}

/** @deprecated use loadMonorepoEnv */
export const loadTransactellerEnv = loadMonorepoEnv;
