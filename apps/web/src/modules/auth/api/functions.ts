import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { ASSIGNABLE_ROUTE_PERMISSIONS } from "../constants";
import type { RoutePermission, Role } from "../types";

const roleSchema = z.enum(["super_admin", "admin", "expert"]);
const permissionSchema = z.enum([
  "route_conflict_system",
  "route_transacteller_setting",
  "route_balance_check",
  "route_exdiff_watcher",
  "route_exchange_deposit_check",
  "route_usdt_toman",
  "route_snapshot_watch",
  "route_currency_history",
  "user_management",
] as [RoutePermission, ...RoutePermission[]]);

const permissionsPayload = z.object({
  routePermissions: z.array(permissionSchema),
  writePermissions: z.array(permissionSchema),
});

function assertAssignablePermissions(role: Role, routePermissions: RoutePermission[]) {
  if (role === "super_admin") return;
  for (const p of routePermissions) {
    if (!ASSIGNABLE_ROUTE_PERMISSIONS.includes(p)) {
      throw new Error("Invalid permissions for this role.");
    }
  }
}

export const loginUser = createServerFn({ method: "POST" })
  .validator(
    z.object({
      username: z.string().min(3).max(50),
      password: z.string().min(1),
    }),
  )
  .handler(async ({ data }) => {
    const { loginWithCredentials } = await import("../server/auth.server");
    const user = await loginWithCredentials(data.username, data.password);
    return {
      username: user.username,
      role: user.role,
      permissions: user.routePermissions,
      writePermissions: user.writePermissions,
    };
  });

export const logoutUser = createServerFn({ method: "POST" }).handler(async () => {
  const { logoutSession } = await import("../server/auth.server");
  await logoutSession();
  return { ok: true };
});

export const getCurrentUser = createServerFn({ method: "GET" }).handler(async () => {
  const { getCurrentSessionUser } = await import("../server/auth.server");
  const user = await getCurrentSessionUser();
  if (!user) return null;
  return {
    username: user.username,
    role: user.role,
    permissions: user.routePermissions,
    writePermissions: user.writePermissions,
  };
});

export const fetchDashboardUsers = createServerFn({ method: "GET" }).handler(async () => {
  const { requireSuperAdmin } = await import("../server/guard.server");
  const { listUsers } = await import("../server/users.server");
  await requireSuperAdmin();
  const users = await listUsers();
  return users.map((u) => ({
    id: u.id,
    username: u.username,
    role: u.role,
    routePermissions: u.routePermissions,
    writePermissions: u.writePermissions,
    isActive: u.isActive,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  }));
});

export const createDashboardUser = createServerFn({ method: "POST" })
  .validator(
    z.object({
      username: z.string().min(3).max(50),
      password: z.string().min(6),
      role: roleSchema,
      routePermissions: z.array(permissionSchema),
      writePermissions: z.array(permissionSchema),
    }),
  )
  .handler(async ({ data }) => {
    const { requireSuperAdmin } = await import("../server/guard.server");
    const { createUser } = await import("../server/users.server");
    await requireSuperAdmin();
    assertAssignablePermissions(data.role, data.routePermissions);
    const user = await createUser(data);
    return {
      id: user.id,
      username: user.username,
      role: user.role,
      routePermissions: user.routePermissions,
      writePermissions: user.writePermissions,
      isActive: user.isActive,
    };
  });

export const updateDashboardUser = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.number().int().positive(),
      password: z.string().min(6).optional(),
      role: roleSchema.optional(),
      routePermissions: z.array(permissionSchema).optional(),
      writePermissions: z.array(permissionSchema).optional(),
      isActive: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireSuperAdmin } = await import("../server/guard.server");
    const { updateUser } = await import("../server/users.server");
    const current = await requireSuperAdmin();
    if (data.id === current.id && data.isActive === false) {
      throw new Error("You cannot deactivate your own account.");
    }
    if (data.routePermissions) {
      assertAssignablePermissions(data.role ?? "expert", data.routePermissions);
    }
    const user = await updateUser(data);
    return {
      id: user.id,
      username: user.username,
      role: user.role,
      routePermissions: user.routePermissions,
      writePermissions: user.writePermissions,
      isActive: user.isActive,
    };
  });

export const deleteDashboardUser = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.number().int().positive() }))
  .handler(async ({ data }) => {
    const { requireSuperAdmin } = await import("../server/guard.server");
    const { deleteUser } = await import("../server/users.server");
    const current = await requireSuperAdmin();
    if (data.id === current.id) {
      throw new Error("You cannot delete your own account.");
    }
    await deleteUser(data.id);
    return { ok: true };
  });

export type { permissionsPayload };
