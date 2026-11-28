import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface HubCardProps {
  icon: string;
  title: string;
  onClick?: () => void;
  badge?: ReactNode;
  disabled?: boolean;
  className?: string;
}

export function HubCard({
  icon,
  title,
  onClick,
  badge,
  disabled,
  className,
}: HubCardProps) {
  return (
    <div
      role={disabled ? undefined : "button"}
      tabIndex={disabled ? undefined : 0}
      onClick={disabled ? undefined : onClick}
      onKeyDown={
        disabled
          ? undefined
          : (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick?.();
              }
            }
      }
      className={cn(
        "glass-panel transition-all duration-300",
        disabled
          ? "cursor-not-allowed opacity-60"
          : "cursor-pointer hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-[var(--shadow-glow)]",
        className,
      )}
    >
      <div className="p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-lg ring-1 ring-primary/20 transition-all duration-300 group-hover:bg-primary/15">
              {icon}
            </div>
            <h2 className="min-w-0 flex-1 text-sm font-semibold leading-snug text-foreground">
              {title}
            </h2>
          </div>
          {badge}
        </div>
      </div>
    </div>
  );
}

export function HubCardGrid({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3", className)}>
      {children}
    </div>
  );
}
