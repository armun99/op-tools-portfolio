import type { RoutePermission } from "@/lib/auth";

/** Lifecycle of a product module in the super app */
export type AppStatus = "active" | "planned" | "hidden";

export type AppNavGroup = "tools" | "admin";

/**
 * One row per product tool — drives header nav and dashboard home.
 * When adding a new app: extend RoutePermission in lib/auth.tsx, then add here.
 */
export interface AppDefinition {
  id: string;
  name: string;
  description: string;
  icon: string;
  /** Header / nav label */
  navLabel: string;
  route: string;
  permission: RoutePermission;
  status: AppStatus;
  navGroup: AppNavGroup;
  badge?: string;
}

export const APP_NAV_GROUPS: { id: AppNavGroup; title: string }[] = [
  { id: "tools", title: "Tools" },
  { id: "admin", title: "Admin" },
];

export const APPS: AppDefinition[] = [
  {
    id: "transacteller",
    name: "Transacteller",
    description: "Blockchain transaction monitoring and address settings",
    icon: "⚙️",
    navLabel: "Transacteller",
    route: "/dashboard/transactellersetting/addresses",
    permission: "route_transacteller_setting",
    status: "active",
    navGroup: "tools",
  },
  {
    id: "conflict-system",
    name: "Crypto Conflict System",
    description: "Crypto transaction conflict checks",
    icon: "🔗",
    navLabel: "Conflicts",
    route: "/conflictsystem",
    permission: "route_conflict_system",
    status: "active",
    navGroup: "tools",
  },
  {
    id: "balanceguard",
    name: "BalanceGuard",
    description: "Wallet balance monitoring across networks",
    icon: "💰",
    navLabel: "BalanceGuard",
    route: "/dashboard/balancecheck/monitors",
    permission: "route_balance_check",
    status: "active",
    navGroup: "tools",
  },
  {
    id: "exdiff",
    name: "exdiffWatcher",
    description: "Exchange price difference monitoring",
    icon: "🔍",
    navLabel: "Exdiff",
    route: "/dashboard/exdiff/sources",
    permission: "route_exdiff_watcher",
    status: "active",
    navGroup: "tools",
  },
  {
    id: "exchange-deposit",
    name: "Deposit & Withdrawal Status",
    description: "Check deposit and withdrawal status on exchanges",
    icon: "🏦",
    navLabel: "Deposits",
    route: "/dashboard/exchange-deposit-check/enhanced",
    permission: "route_exchange_deposit_check",
    status: "active",
    navGroup: "tools",
  },
  {
    id: "snapshot-watch",
    name: "Snapshot Watch",
    description: "Hourly USDT balance reports (optional 10‑min chart)",
    icon: "📸",
    navLabel: "Snapshots",
    route: "/dashboard/snapshot-watch/hourly",
    permission: "route_snapshot_watch",
    status: "active",
    navGroup: "tools",
  },
  {
    id: "currency-history",
    name: "Currency Chronicle",
    description: "History book of currency listings, incidents, rebrands, and delistings",
    icon: "📖",
    navLabel: "Chronicle",
    route: "/dashboard/currency-history",
    permission: "route_currency_history",
    status: "hidden",
    navGroup: "tools",
  },
  {
    id: "admin-users",
    name: "User Management",
    description: "Users and permissions",
    icon: "👥",
    navLabel: "Users",
    route: "/dashboard/admin/users",
    permission: "user_management",
    status: "active",
    navGroup: "admin",
  },
];

export function appsForNavGroup(group: AppNavGroup) {
  return APPS.filter((a) => a.navGroup === group && a.status !== "hidden");
}

export function activeApps() {
  return APPS.filter((a) => a.status === "active");
}

/** Apps shown in the header tool selector (active tools + admin). */
export function navApps() {
  return APPS.filter((a) => a.status === "active");
}

/** Best-matching app for the current path (longest route prefix wins). */
export function appForPath(pathname: string) {
  const candidates = navApps()
    .map((app) => {
      const base = app.route.split("/").slice(0, 3).join("/");
      return { app, base };
    })
    .filter(({ base }) => pathname === base || pathname.startsWith(`${base}/`))
    .sort((a, b) => b.base.length - a.base.length);

  return candidates[0]?.app ?? null;
}
