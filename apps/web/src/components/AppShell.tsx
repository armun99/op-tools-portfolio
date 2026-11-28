import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { appForPath, navApps } from "@/config/apps.registry";
import { AppLogoWide } from "@/components/AppLogo";
import { PillNav } from "@/components/PillNav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Toaster } from "@/components/ui/sonner";
import { useAuth, ROLE_LABEL_FA, authLogout } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { Spinner } from "./ui";

function useScrollDirectionHidden(threshold = 12) {
  const [hidden, setHidden] = useState(false);
  const lastY = useRef(0);

  useEffect(() => {
    lastY.current = window.scrollY;

    const onScroll = () => {
      const y = window.scrollY;
      const delta = y - lastY.current;

      if (y <= 8) {
        setHidden(false);
      } else if (delta > threshold) {
        setHidden(true);
      } else if (delta < -threshold) {
        setHidden(false);
      }

      lastY.current = y;
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [threshold]);

  return hidden;
}

export function AppShell({ children }: { children: ReactNode }) {
  const [headerHeight, setHeaderHeight] = useState(0);
  const navHidden = useScrollDirectionHidden();

  return (
    <div className="relative z-10 min-h-screen bg-transparent">
      <AppHeader hidden={navHidden} onHeightChange={setHeaderHeight} />
      <main
        className="px-4 pb-6 pt-6 md:px-8 md:pb-8 md:pt-8"
        style={{ paddingTop: headerHeight ? headerHeight + 24 : undefined }}
      >
        <div className="mx-auto max-w-7xl">{children}</div>
      </main>
      <Toaster position="top-center" dir="ltr" richColors closeButton />
    </div>
  );
}

function AppHeader({
  hidden,
  onHeightChange,
}: {
  hidden: boolean;
  onHeightChange: (height: number) => void;
}) {
  const { user, hasPermission, setUser } = useAuth();
  const router = useRouter();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [loggingOut, setLoggingOut] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  const tools = useMemo(
    () => navApps().filter((app) => hasPermission(app.permission)),
    [hasPermission],
  );

  const current = appForPath(pathname);
  const currentId = current?.id ?? tools[0]?.id ?? "";

  useLayoutEffect(() => {
    const el = headerRef.current;
    if (!el) return;

    const update = () => onHeightChange(el.offsetHeight);
    update();

    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [onHeightChange, tools.length]);

  const handleLogout = async () => {
    setLoggingOut(true);
    await authLogout(setUser);
    setLoggingOut(false);
    setConfirmLogout(false);
    router.navigate({ to: "/" });
  };

  return (
    <header
      ref={headerRef}
      dir="ltr"
      className={cn(
        "fixed inset-x-0 top-0 z-40 border-b border-transparent bg-background/75 backdrop-blur-md transition-[opacity,transform] duration-300 ease-in-out will-change-transform",
        hidden
          ? "pointer-events-none -translate-y-full opacity-0"
          : "translate-y-0 opacity-100",
      )}
    >
      <div className="mx-auto max-w-7xl px-4 py-4 md:px-8">
        {/* Top row: logo centered, account actions on the side */}
        <div className="relative flex items-center justify-center">
          <Link to="/dashboard" className="shrink-0">
            <AppLogoWide />
          </Link>

          <div className="absolute start-0 top-1/2 flex -translate-y-1/2 items-center gap-2">
            {user && (
              <div className="hidden items-center gap-2 sm:flex">
                <div className="grid h-8 w-8 place-items-center rounded-full bg-muted text-sm">
                  👤
                </div>
                <div className="min-w-0 text-left">
                  <div className="truncate text-sm font-semibold">{user.username}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {ROLE_LABEL_FA[user.role]}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="absolute end-0 top-1/2 flex -translate-y-1/2 items-center gap-2">
            <ThemeToggle />

            {!confirmLogout ? (
              <button
                type="button"
                onClick={() => setConfirmLogout(true)}
                className="rounded-full border border-border px-3 py-1.5 text-sm text-destructive transition hover:bg-destructive/10"
              >
                Logout
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className="rounded-full bg-destructive px-3 py-1.5 text-xs font-medium text-destructive-foreground disabled:opacity-60"
                >
                  {loggingOut ? <Spinner className="h-3 w-3" /> : "Confirm"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmLogout(false)}
                  className="rounded-full border border-border px-3 py-1.5 text-xs"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Pill nav under logo */}
        {tools.length > 0 && (
          <PillNav items={tools} activeId={currentId} className="mt-4" />
        )}
      </div>
    </header>
  );
}
