import { canManageUsers, hasRoutePermission, hasWritePermission } from "../permissions";
import type { RoutePermission, SessionUser } from "../types";
import { getCurrentSessionUser } from "./auth.server";

export async function requireAuth(): Promise<SessionUser> {
  const user = await getCurrentSessionUser();
  if (!user) throw new Error("Unauthorized");
  return user;
}

export async function requireSuperAdmin(): Promise<SessionUser> {
  const user = await requireAuth();
  if (!canManageUsers(user)) throw new Error("Forbidden");
  return user;
}

export async function requireRoutePermission(
  permission: RoutePermission,
): Promise<SessionUser> {
  const user = await requireAuth();
  if (!hasRoutePermission(user, permission)) throw new Error("Forbidden");
  return user;
}

export async function requireWritePermission(
  permission: RoutePermission,
): Promise<SessionUser> {
  const user = await requireRoutePermission(permission);
  if (!hasWritePermission(user, permission)) throw new Error("Forbidden");
  return user;
}
