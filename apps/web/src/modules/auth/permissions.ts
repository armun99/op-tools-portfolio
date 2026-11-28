import { ALL_ROUTE_PERMISSIONS } from "./constants";
import type { RoutePermission, Role, SessionUser } from "./types";

export function normalizePermissions(
  routePermissions: RoutePermission[],
  writePermissions: RoutePermission[],
): { routePermissions: RoutePermission[]; writePermissions: RoutePermission[] } {
  const routes = [...new Set(routePermissions)];
  const writes = writePermissions.filter((p) => routes.includes(p));
  return { routePermissions: routes, writePermissions: writes };
}

export function fullAccessForRole(role: Role): {
  routePermissions: RoutePermission[];
  writePermissions: RoutePermission[];
} {
  if (role === "super_admin") {
    return {
      routePermissions: [...ALL_ROUTE_PERMISSIONS],
      writePermissions: [...ALL_ROUTE_PERMISSIONS],
    };
  }
  return { routePermissions: [], writePermissions: [] };
}

export function hasRoutePermission(user: SessionUser | null, permission: RoutePermission): boolean {
  if (!user) return false;
  if (user.role === "super_admin") return true;
  if (permission === "user_management") return false;
  return user.routePermissions.includes(permission);
}

export function hasWritePermission(user: SessionUser | null, permission: RoutePermission): boolean {
  if (!user) return false;
  if (user.role === "super_admin") return true;
  if (permission === "user_management") return false;
  return (
    user.routePermissions.includes(permission) &&
    user.writePermissions.includes(permission)
  );
}

export function canManageUsers(user: SessionUser | null): boolean {
  return user?.role === "super_admin";
}
