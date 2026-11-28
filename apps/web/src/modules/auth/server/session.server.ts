import { useSession } from "@tanstack/react-start/server";
import { loadMonorepoEnv } from "@/modules/transacteller/server/env.server";
import type { RoutePermission, Role } from "../types";

export interface AppSessionData {
  userId?: number;
  username?: string;
  role?: Role;
  routePermissions?: RoutePermission[];
  writePermissions?: RoutePermission[];
}

function sessionPassword(): string {
  loadMonorepoEnv();
  const secret = process.env.SESSION_SECRET?.trim();
  if (!secret || secret.length < 32) {
    throw new Error(
      "SESSION_SECRET must be set in .env (at least 32 characters) for dashboard login.",
    );
  }
  return secret;
}

/** Secure cookies when users reach the site over HTTPS (incl. Cloudflare Flexible). */
function sessionCookieSecure(): boolean {
  loadMonorepoEnv();
  if (process.env.SESSION_COOKIE_SECURE === "false") return false;
  if (process.env.SESSION_COOKIE_SECURE === "true") return true;
  // Production + Cloudflare Flexible: browser uses HTTPS; cookie should be Secure.
  return process.env.NODE_ENV === "production";
}

export function getSessionConfig() {
  return {
    name: "op-dashboard-session",
    password: sessionPassword(),
    maxAge: 60 * 60 * 24 * 7,
    cookie: {
      httpOnly: true,
      secure: sessionCookieSecure(),
      sameSite: "lax" as const,
      path: "/",
    },
  };
}

export async function useAppSession() {
  return useSession<AppSessionData>(getSessionConfig());
}
