import { type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, forwardRef } from "react";

export { BackLink } from "./back-link";

export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

/* Button */
type BtnVariant = "primary" | "ghost" | "danger" | "outline";
interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: BtnVariant;
  loading?: boolean;
}
export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button(
  { variant = "primary", loading, className, children, disabled, ...rest },
  ref,
) {
  const base = "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition disabled:opacity-60 disabled:cursor-not-allowed";
  const variants: Record<BtnVariant, string> = {
    primary: "btn-primary",
    ghost: "btn-glass-ghost text-foreground",
    outline: "btn-glass text-foreground",
    danger: "btn-glass-destructive",
  };
  return (
    <button ref={ref} className={cn(base, variants[variant], className)} disabled={disabled || loading} {...rest}>
      {loading && <Spinner className="h-4 w-4" />}
      {children}
    </button>
  );
});

/* Input */
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...rest }, ref,
) {
  return (
    <input
      ref={ref}
      className={cn(
        "w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 outline-none transition focus:border-primary/60 focus:ring-2 focus:ring-ring/30",
        className,
      )}
      {...rest}
    />
  );
});

/* Card / Panel */
export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("glass-panel p-6", className)}>{children}</div>;
}

/* Alert */
type AlertKind = "success" | "error" | "info" | "warning";
export function Alert({ kind = "info", children }: { kind?: AlertKind; children: ReactNode }) {
  const styles: Record<AlertKind, string> = {
    success: "border-success/30 bg-success/10 text-success",
    error: "border-destructive/40 bg-destructive/10 text-destructive",
    info: "border-border bg-muted/50 text-foreground",
    warning: "border-warning/40 bg-warning/10 text-warning",
  };
  return (
    <div className={cn("rounded-xl border px-4 py-3 text-sm", styles[kind])}>
      {children}
    </div>
  );
}

/* Spinner */
export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cn("animate-spin", className)} viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.25" />
      <path d="M22 12a10 10 0 0 1-10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/* PageHeader */
export function PageHeader({
  title, subtitle, action,
}: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-8 flex items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/* Hub tile */
export function HubTile({
  title, description, icon, onClick,
}: { title: string; description: string; icon?: ReactNode; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="glass-panel group relative flex flex-col items-start gap-3 p-6 text-left transition hover:border-primary/40 hover:shadow-[var(--shadow-glow)]"
    >
      {icon && (
        <div className="grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-primary/30 to-primary/5 text-primary text-2xl">
          {icon}
        </div>
      )}
      <div className="text-base font-semibold text-foreground">{title}</div>
      <div className="text-sm text-muted-foreground">{description}</div>
      <div className="mt-2 text-xs text-primary opacity-0 transition group-hover:opacity-100">Open →</div>
    </button>
  );
}
