import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { DEMO_MODE } from "./api";
import {
  getCurrentUser,
  logoutUser,
  type Role,
  type RoutePermission,
  ROLE_LABEL_FA,
  hasRoutePermission,
  hasWritePermission,
  canManageUsers,
} from "@/modules/auth";

export type { Role, RoutePermission };

export interface User {
  username: string;
  role: Role;
  permissions: RoutePermission[];
  writePermissions: RoutePermission[];
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  refresh: () => Promise<void>;
  setUser: (u: User | null) => void;
  hasPermission: (p: RoutePermission) => boolean;
  hasWritePermission: (p: RoutePermission) => boolean;
  canManageUsers: () => boolean;
}

const DEMO_USER: User = {
  username: "demo",
  role: "super_admin",
  permissions: [
    "route_conflict_system",
    "route_transacteller_setting",
    "route_balance_check",
    "route_exdiff_watcher",
    "route_exchange_deposit_check",
    "route_usdt_toman",
    "route_snapshot_watch",
    "route_currency_history",
    "user_management",
  ],
  writePermissions: [
    "route_conflict_system",
    "route_transacteller_setting",
    "route_balance_check",
    "route_exdiff_watcher",
    "route_exchange_deposit_check",
    "route_usdt_toman",
    "route_snapshot_watch",
    "route_currency_history",
    "user_management",
  ],
};

const STORAGE_KEY = "op_demo_auth";

const AuthContext = createContext<AuthContextValue | null>(null);

function toContextUser(data: {
  username: string;
  role: Role;
  permissions: RoutePermission[];
  writePermissions: RoutePermission[];
}): User {
  return {
    username: data.username,
    role: data.role,
    permissions: data.permissions,
    writePermissions: data.writePermissions,
  };
}

function sessionUserFromDemo(user: User | null) {
  if (!user) return null;
  return {
    id: 0,
    username: user.username,
    role: user.role,
    routePermissions: user.permissions,
    writePermissions: user.writePermissions,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    if (DEMO_MODE) {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === "1") setUser(DEMO_USER);
      else setUser(null);
      setLoading(false);
      return;
    }
    try {
      const data = await getCurrentUser();
      if (data?.username) {
        setUser(
          toContextUser({
            username: data.username,
            role: data.role,
            permissions: data.permissions,
            writePermissions: data.writePermissions,
          }),
        );
      } else {
        setUser(null);
      }
    } catch (err) {
      // Transient DB/network errors should not sign the user out mid-session.
      console.warn("[auth] getCurrentUser failed:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const checkPermission = (p: RoutePermission) =>
    hasRoutePermission(sessionUserFromDemo(user), p);

  const checkWritePermission = (p: RoutePermission) =>
    hasWritePermission(sessionUserFromDemo(user), p);

  const checkManageUsers = () => canManageUsers(sessionUserFromDemo(user));

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        refresh,
        setUser,
        hasPermission: checkPermission,
        hasWritePermission: checkWritePermission,
        canManageUsers: checkManageUsers,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

export { ROLE_LABEL_FA };

export function demoLogin(setUser: (u: User | null) => void) {
  localStorage.setItem(STORAGE_KEY, "1");
  setUser(DEMO_USER);
}

export function demoLogout(setUser: (u: User | null) => void) {
  localStorage.removeItem(STORAGE_KEY);
  setUser(null);
}

export async function authLogout(setUser: (u: User | null) => void) {
  if (!DEMO_MODE) {
    try {
      await logoutUser();
    } catch {
      /* ignore */
    }
  }
  demoLogout(setUser);
}
