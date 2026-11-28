import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export function DepositStatusBadge({ enabled }: { enabled: boolean }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "font-normal",
        enabled
          ? "border-success/50 bg-success/10 text-success"
          : "border-destructive/50 bg-destructive/10 text-destructive",
      )}
    >
      {enabled ? "Active" : "Inactive"}
    </Badge>
  );
}

export function NetworkStatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={cn(
        "inline-block min-w-[50px] rounded-lg px-2 py-1 text-xs font-semibold",
        active
          ? "border border-success/50 bg-success/10 text-success"
          : "border border-destructive/50 bg-destructive/10 text-destructive",
      )}
    >
      {active ? "Active" : "Inactive"}
    </span>
  );
}
