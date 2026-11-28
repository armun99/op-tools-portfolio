import type { ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { PageHeader } from "@/components/ui";
import { cn } from "@/lib/utils";

export interface ToolTab {
  label: string;
  to: string;
  icon?: string;
}

interface ToolTabsLayoutProps {
  title: string;
  subtitle?: string;
  tabs: readonly ToolTab[];
  children: ReactNode;
}

/** Service shell with URL-based horizontal tabs (replaces hub card grid). */
export function ToolTabsLayout({ title, subtitle, tabs, children }: ToolTabsLayoutProps) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <div dir="ltr" className="text-left">
      <PageHeader title={title} subtitle={subtitle} />

      {tabs.length > 1 && (
        <nav
          className="mb-6 flex flex-wrap gap-0.5 border-b border-white/10"
          aria-label="Service sections"
        >
          {tabs.map((tab) => {
            const active = pathname === tab.to || pathname.startsWith(`${tab.to}/`);
            return (
              <Link
                key={tab.to}
                to={tab.to}
                className={cn(
                  "relative px-4 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {tab.icon && <span className="mr-1.5 inline-block">{tab.icon}</span>}
                {tab.label}
                {active && (
                  <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-primary" />
                )}
              </Link>
            );
          })}
        </nav>
      )}

      {children}
    </div>
  );
}
