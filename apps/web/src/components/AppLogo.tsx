import { cn } from "@/lib/utils";

type AppLogoProps = {
  className?: string;
  /** Sidebar / header mark */
  size?: "sm" | "md" | "lg";
};

const sizes = {
  sm: "h-9 w-9",
  md: "h-11 w-11",
  lg: "h-14 w-14",
};

export function AppLogo({ className, size = "md" }: AppLogoProps) {
  const dim = sizes[size];
  return (
    <>
      <img
        src="/ops_logo_dark.svg"
        alt="OPS"
        className={cn(dim, "hidden object-contain dark:block", className)}
      />
      <img
        src="/ops_logo_vector.svg"
        alt="OPS"
        className={cn(dim, "object-contain dark:hidden", className)}
      />
    </>
  );
}

export function AppLogoWide({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <AppLogo size="md" />
      <div className="min-w-0 text-left">
        <div className="text-sm font-bold leading-tight text-foreground">OP tools</div>
        <div className="text-xs text-muted-foreground">Operations dashboard</div>
      </div>
    </div>
  );
}
