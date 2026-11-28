import { verifyPassword } from "./password.server";
import {
  ensureAuthSchema,
  findUserById,
  findUserWithPasswordByUsername,
  toSessionUser,
} from "./users.server";
import { useAppSession } from "./session.server";
import type { SessionUser } from "../types";

let schemaReady: Promise<void> | undefined;
/** After DB saturation, skip schema/verify attempts briefly to avoid connection storms. */
let dbBackoffUntil = 0;
/** Last successful DB user verify per userId (ms). */
const lastDbVerifyByUser = new Map<number, number>();
const DB_VERIFY_TTL_MS = 60_000;
const DB_BACKOFF_MS = 60_000;

function isDbSaturated(err: unknown) {
  const code = (err as { code?: string })?.code;
  return code === "ER_CON_COUNT_ERROR" || code === "ER_TOO_MANY_USER_CONNECTIONS";
}

export function ensureAuthReady() {
  if (Date.now() < dbBackoffUntil) {
    return Promise.reject(new Error("Database temporarily unavailable (connection limit)."));
  }
  if (!schemaReady) {
    schemaReady = ensureAuthSchema().catch((err) => {
      schemaReady = undefined;
      if (isDbSaturated(err)) {
        dbBackoffUntil = Date.now() + DB_BACKOFF_MS;
      }
      throw err;
    });
  }
  return schemaReady;
}

export async function loginWithCredentials(
  username: string,
  password: string,
): Promise<SessionUser> {
  await ensureAuthReady();

  const record = await findUserWithPasswordByUsername(username);
  if (!record || !record.isActive || !verifyPassword(password, record.passwordHash)) {
    throw new Error("Invalid username or password.");
  }

  const sessionUser = toSessionUser(record);
  const session = await useAppSession();
  await session.update({
    userId: sessionUser.id,
    username: sessionUser.username,
    role: sessionUser.role,
    routePermissions: sessionUser.routePermissions,
    writePermissions: sessionUser.writePermissions,
  });

  return sessionUser;
}

export async function logoutSession() {
  const session = await useAppSession();
  await session.clear();
}

export async function getCurrentSessionUser(): Promise<SessionUser | null> {
  const session = await useAppSession();
  const { userId, username, role, routePermissions, writePermissions } = session.data;
  if (!userId || !username || !role) return null;

  const cachedSession: SessionUser = {
    id: userId,
    username,
    role,
    routePermissions: (routePermissions ?? []) as SessionUser["routePermissions"],
    writePermissions: (writePermissions ?? []) as SessionUser["writePermissions"],
  };

  // Reuse cookie session during backoff / recent verify — avoids opening MySQL on every click
  // (e.g. Load charts) when the remote server is already at max_connections.
  const lastVerify = lastDbVerifyByUser.get(userId) ?? 0;
  if (Date.now() < dbBackoffUntil || Date.now() - lastVerify < DB_VERIFY_TTL_MS) {
    return cachedSession;
  }

  try {
    await ensureAuthReady();
    const user = await findUserById(userId);
    if (!user || !user.isActive) {
      await session.clear();
      lastDbVerifyByUser.delete(userId);
      return null;
    }
    lastDbVerifyByUser.set(userId, Date.now());
    const fresh = toSessionUser(user);
    // Keep cookie in sync with DB (admin may have changed route/write permissions)
    await session.update({
      userId: fresh.id,
      username: fresh.username,
      role: fresh.role,
      routePermissions: fresh.routePermissions,
      writePermissions: fresh.writePermissions,
    });
    return fresh;
  } catch (err) {
    if (isDbSaturated(err)) {
      dbBackoffUntil = Date.now() + DB_BACKOFF_MS;
    }
    console.warn("[auth] Could not verify session in DB — using cookie session:", err);
    return cachedSession;
  }
}
