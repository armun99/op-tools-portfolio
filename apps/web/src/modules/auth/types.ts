export type Role = "super_admin" | "admin" | "expert";

export type RoutePermission =
  | "route_conflict_system"
  | "route_transacteller_setting"
  | "route_balance_check"
  | "route_exdiff_watcher"
  | "route_exchange_deposit_check"
  | "route_usdt_toman"
  | "route_snapshot_watch"
  | "route_currency_history"
  | "user_management";

export interface DashboardUser {
  id: number;
  username: string;
  role: Role;
  routePermissions: RoutePermission[];
  writePermissions: RoutePermission[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SessionUser {
  id: number;
  username: string;
  role: Role;
  routePermissions: RoutePermission[];
  writePermissions: RoutePermission[];
}

export interface CreateUserInput {
  username: string;
  password: string;
  role: Role;
  routePermissions: RoutePermission[];
  writePermissions: RoutePermission[];
}

export interface UpdateUserInput {
  id: number;
  password?: string;
  role?: Role;
  routePermissions?: RoutePermission[];
  writePermissions?: RoutePermission[];
  isActive?: boolean;
}
