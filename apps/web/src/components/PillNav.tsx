import { Link } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { AppDefinition, AppNavGroup } from "@/config/apps.registry";
import { APP_NAV_GROUPS } from "@/config/apps.registry";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type PillNavProps = {
  items: AppDefinition[];
  activeId: string;
  className?: string;
};

function groupItems(items: AppDefinition[]) {
  return APP_NAV_GROUPS.map((group) => ({
    ...group,
    apps: items.filter((app) => app.navGroup === group.id),
  })).filter((g) => g.apps.length > 0);
}

export function PillNav({ items, activeId, className }: PillNavProps) {
  const active = items.find((app) => app.id === activeId) ?? items[0];
  const groups = useMemo(() => groupItems(items), [items]);

  if (!items.length) return null;

  return (
    <nav aria-label="Tools" className={cn("flex justify-center", className)}>
      {/* Compact menu on phone/tablet — no horizontal scroll */}
      <div className="lg:hidden">
        <MobileToolsMenu items={items} groups={groups} active={active} />
      </div>

      {/* Full pill bar on large screens */}
      <div className="hidden lg:block">
        <DesktopPillBar items={items} activeId={active?.id ?? ""} />
      </div>
    </nav>
  );
}

function MobileToolsMenu({
  items,
  groups,
  active,
}: {
  items: AppDefinition[];
  groups: { id: AppNavGroup; title: string; apps: AppDefinition[] }[];
  active?: AppDefinition;
}) {
  const [open, setOpen] = useState(false);

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex max-w-[min(100vw-2rem,22rem)] items-center gap-2 rounded-full",
            "border border-border/50 bg-background/30 px-4 py-2.5 text-sm font-medium shadow-sm",
            "backdrop-blur-md dark:border-white/[0.06] dark:bg-[#0a0a0a]/[0.35]",
          )}
        >
          <span className="text-base leading-none">{active?.icon ?? "☰"}</span>
          <span className="truncate">{active?.navLabel ?? "Tools"}</span>
          <span className="text-xs text-muted-foreground">
            {items.length} tools
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center" className="w-64">
        {groups.map((group, index) => (
          <div key={group.id}>
            {index > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel>{group.title}</DropdownMenuLabel>
            {group.apps.map((app) => {
              const isActive = app.id === active?.id;
              return (
                <DropdownMenuItem key={app.id} asChild>
                  <Link
                    to={app.route}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "flex cursor-pointer items-center gap-2",
                      isActive && "bg-accent font-medium",
                    )}
                  >
                    <span>{app.icon}</span>
                    <span className="min-w-0 flex-1 truncate">{app.name}</span>
                    {app.badge && (
                      <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                        {app.badge}
                      </span>
                    )}
                  </Link>
                </DropdownMenuItem>
              );
            })}
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function DesktopPillBar({
  items,
  activeId,
}: {
  items: AppDefinition[];
  activeId: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [indicator, setIndicator] = useState({ left: 0, width: 0, ready: false });

  const updateIndicator = () => {
    const track = trackRef.current;
    if (!track) return;
    const el = track.querySelector<HTMLElement>(`[data-pill-id="${activeId}"]`);
    if (!el) {
      setIndicator((s) => ({ ...s, ready: false }));
      return;
    }
    const trackRect = track.getBoundingClientRect();
    const itemRect = el.getBoundingClientRect();
    setIndicator({
      left: itemRect.left - trackRect.left + track.scrollLeft,
      width: itemRect.width,
      ready: true,
    });
  };

  useLayoutEffect(() => {
    updateIndicator();
  }, [activeId, items]);

  useEffect(() => {
    window.addEventListener("resize", updateIndicator);
    return () => window.removeEventListener("resize", updateIndicator);
  }, [activeId, items]);

  return (
    <div
      ref={trackRef}
      className={cn(
        "relative inline-flex max-w-full flex-nowrap items-center justify-center gap-1",
        "rounded-full border border-border/50 bg-background/30 p-1.5 shadow-sm",
        "backdrop-blur-md dark:border-white/[0.06] dark:bg-[#0a0a0a]/[0.35]",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute top-1.5 bottom-1.5 rounded-full",
          "bg-primary shadow-glow transition-all duration-300 ease-out",
          indicator.ready ? "opacity-100" : "opacity-0",
        )}
        style={{
          left: indicator.left,
          width: indicator.width,
        }}
      />

      {items.map((app) => {
        const isActive = app.id === activeId;
        return (
          <Link
            key={app.id}
            to={app.route}
            data-pill-id={app.id}
            title={app.name}
            className={cn(
              "relative z-10 inline-flex items-center gap-1.5 rounded-full",
              "px-3 py-2 text-sm font-medium transition-colors duration-200",
              isActive
                ? "text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <span className="text-base leading-none">{app.icon}</span>
            <span className="whitespace-nowrap">{app.navLabel}</span>
            {app.badge && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                  isActive
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-primary/15 text-primary",
                )}
              >
                {app.badge}
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );
}
