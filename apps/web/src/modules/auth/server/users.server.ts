import type { RowDataPacket } from "mysql2";
import { loadMonorepoEnv } from "@/modules/transacteller/server/env.server";
import { fullAccessForRole, normalizePermissions } from "../permissions";
import type {
  CreateUserInput,
  DashboardUser,
  RoutePermission,
  Role,
  SessionUser,
  UpdateUserInput,
} from "../types";
import { getUsersTableName, query } from "./db.server";
import { hashPassword } from "./password.server";

interface UserRow extends RowDataPacket {
  id: number;
  username: string;
  password_hash: string;
  role: Role;
  route_permissions: string | RoutePermission[];
  write_permissions: string | RoutePermission[];
  is_active: number | boolean;
  created_at: Date;
  updated_at: Date;
}

function parseJsonArray<T>(value: string | T[]): T[] {
  if (Array.isArray(value)) return value;
  if (!value) return [];
  try {
    const parsed = JSON.parse(value) as T[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function mapRow(row: UserRow): DashboardUser {
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    routePermissions: parseJsonArray<RoutePermission>(row.route_permissions),
    writePermissions: parseJsonArray<RoutePermission>(row.write_permissions),
    isActive: Boolean(row.is_active),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export function toSessionUser(user: DashboardUser): SessionUser {
  if (user.role === "super_admin") {
    const full = fullAccessForRole("super_admin");
    return {
      id: user.id,
      username: user.username,
      role: user.role,
      routePermissions: full.routePermissions,
      writePermissions: full.writePermissions,
    };
  }
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    routePermissions: user.routePermissions,
    writePermissions: user.writePermissions,
  };
}

export async function ensureAuthSchema() {
  const table = getUsersTableName();
  // One shot DDL — keep it light so we do not hold connections longer than needed.
  await query(`
    CREATE TABLE IF NOT EXISTS \`${table}\` (
      id INT AUTO_INCREMENT PRIMARY KEY,
      username VARCHAR(50) NOT NULL UNIQUE,
      email VARCHAR(255) NULL,
      password_hash VARCHAR(255) NOT NULL,
      role ENUM('super_admin', 'admin', 'expert') NOT NULL DEFAULT 'expert',
      route_permissions JSON NOT NULL,
      write_permissions JSON NOT NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);

  try {
    await query(`ALTER TABLE \`${table}\` ADD COLUMN email VARCHAR(255) NULL AFTER username`);
  } catch {
    // column already exists
  }

  loadMonorepoEnv();
  const username = process.env.DASHBOARD_SUPER_ADMIN_USERNAME?.trim() || "admin";
  const password = process.env.DASHBOARD_SUPER_ADMIN_PASSWORD?.trim();

  if (!password) {
    console.warn(
      "[auth] DASHBOARD_SUPER_ADMIN_PASSWORD not set — no default super admin seeded.",
    );
    return;
  }

  const existing = await findUserByUsername(username);
  if (existing) return;

  const full = fullAccessForRole("super_admin");
  await insertUser({
    username,
    password,
    role: "super_admin",
    routePermissions: full.routePermissions,
    writePermissions: full.writePermissions,
  });
  console.log(`[auth] Seeded super admin user: ${username}`);
}

async function insertUser(input: CreateUserInput) {
  const table = getUsersTableName();
  const normalized =
    input.role === "super_admin"
      ? fullAccessForRole("super_admin")
      : normalizePermissions(input.routePermissions, input.writePermissions);

  await query(
    `INSERT INTO \`${table}\` (username, password_hash, role, route_permissions, write_permissions)
     VALUES (?, ?, ?, ?, ?)`,
    [
      input.username.trim(),
      hashPassword(input.password),
      input.role,
      JSON.stringify(normalized.routePermissions),
      JSON.stringify(normalized.writePermissions),
    ],
  );
}

export async function findUserByUsername(username: string): Promise<DashboardUser | null> {
  const table = getUsersTableName();
  const rows = await query<UserRow[]>(
    `SELECT * FROM \`${table}\` WHERE username = ? LIMIT 1`,
    [username.trim()],
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function findUserById(id: number): Promise<DashboardUser | null> {
  const table = getUsersTableName();
  const rows = await query<UserRow[]>(
    `SELECT * FROM \`${table}\` WHERE id = ? LIMIT 1`,
    [id],
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function findUserWithPasswordByUsername(
  username: string,
): Promise<(DashboardUser & { passwordHash: string }) | null> {
  const table = getUsersTableName();
  const rows = await query<UserRow[]>(
    `SELECT * FROM \`${table}\` WHERE username = ? LIMIT 1`,
    [username.trim()],
  );
  if (!rows[0]) return null;
  return { ...mapRow(rows[0]), passwordHash: rows[0].password_hash };
}

export async function listUsers(): Promise<DashboardUser[]> {
  const table = getUsersTableName();
  const rows = await query<UserRow[]>(
    `SELECT * FROM \`${table}\` ORDER BY id ASC`,
  );
  return rows.map(mapRow);
}

export async function createUser(input: CreateUserInput): Promise<DashboardUser> {
  const existing = await findUserByUsername(input.username);
  if (existing) {
    throw new Error("This username is already taken.");
  }
  await insertUser(input);
  const created = await findUserByUsername(input.username);
  if (!created) throw new Error("Failed to create user.");
  return created;
}

export async function updateUser(input: UpdateUserInput): Promise<DashboardUser> {
  const current = await findUserById(input.id);
  if (!current) throw new Error("User not found.");

  const table = getUsersTableName();
  const role = input.role ?? current.role;
  const normalized =
    role === "super_admin"
      ? fullAccessForRole("super_admin")
      : normalizePermissions(
          input.routePermissions ?? current.routePermissions,
          input.writePermissions ?? current.writePermissions,
        );

  const fields: string[] = [];
  const values: unknown[] = [];

  if (input.password) {
    fields.push("password_hash = ?");
    values.push(hashPassword(input.password));
  }
  if (input.role !== undefined) {
    fields.push("role = ?");
    values.push(role);
  }
  if (input.routePermissions !== undefined || input.role !== undefined) {
    fields.push("route_permissions = ?");
    values.push(JSON.stringify(normalized.routePermissions));
  }
  if (input.writePermissions !== undefined || input.role !== undefined) {
    fields.push("write_permissions = ?");
    values.push(JSON.stringify(normalized.writePermissions));
  }
  if (input.isActive !== undefined) {
    fields.push("is_active = ?");
    values.push(input.isActive ? 1 : 0);
  }

  if (fields.length === 0) return current;

  values.push(input.id);
  await query(
    `UPDATE \`${table}\` SET ${fields.join(", ")} WHERE id = ?`,
    values,
  );

  const updated = await findUserById(input.id);
  if (!updated) throw new Error("Failed to update user.");
  return updated;
}

export async function deleteUser(id: number): Promise<void> {
  const table = getUsersTableName();
  const user = await findUserById(id);
  if (!user) throw new Error("User not found.");
  if (user.role === "super_admin") {
    const superAdmins = await query<UserRow[]>(
      `SELECT id FROM \`${table}\` WHERE role = 'super_admin' AND is_active = 1`,
    );
    if (superAdmins.length <= 1) {
      throw new Error("At least one active super admin must remain.");
    }
  }
  await query(`DELETE FROM \`${table}\` WHERE id = ?`, [id]);
}
