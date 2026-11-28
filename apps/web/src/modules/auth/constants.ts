import type { RoutePermission, Role } from "./types";

export const ROLE_LABEL_FA: Record<Role, string> = {
  super_admin: "Super Admin",
  admin: "Admin",
  expert: "Expert",
};

/** @deprecated Use ROLE_LABEL_FA (now English) */
export const ROLE_LABEL = ROLE_LABEL_FA;

export const ROUTE_PERMISSION_LABELS: Record<RoutePermission, string> = {
  route_transacteller_setting: "Transacteller Settings",
  route_balance_check: "BalanceGuard",
  route_conflict_system: "Crypto Conflict System",
  route_exdiff_watcher: "exdiffWatcher",
  route_exchange_deposit_check: "Deposit & Withdrawal Status",
  route_usdt_toman: "USDT / Toman",
  route_snapshot_watch: "Snapshot Watch",
  route_currency_history: "Currency Chronicle",
  user_management: "User Management",
};

/** Modules super admin can assign to admin / expert (user_management is super_admin only). */
export const ASSIGNABLE_ROUTE_PERMISSIONS: RoutePermission[] = [
  "route_transacteller_setting",
  "route_balance_check",
  "route_conflict_system",
  "route_exdiff_watcher",
  "route_exchange_deposit_check",
  "route_usdt_toman",
  "route_snapshot_watch",
  "route_currency_history",
];

export const ALL_ROUTE_PERMISSIONS: RoutePermission[] = [
  ...ASSIGNABLE_ROUTE_PERMISSIONS,
  "user_management",
];
