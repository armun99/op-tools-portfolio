import { Link, type LinkProps } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

type BackLinkProps = {
  to: LinkProps["to"];
  label?: string;
  className?: string;
};

export function BackLink({ to, label = "Back", className }: BackLinkProps) {
  return (
    <Link
      to={to}
      className={cn(
        "group -me-1 mb-4 inline-flex items-center gap-1 rounded-md py-1 text-sm text-muted-foreground transition-colors hover:text-foreground",
        className,
      )}
    >
      <ChevronRight
        className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5"
        aria-hidden
      />
      <span>{label}</span>
    </Link>
  );
}
