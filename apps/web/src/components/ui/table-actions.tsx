import type { ReactNode } from "react";
import { Loader2, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TableCell, TableHead } from "@/components/ui/table";
import { cn } from "@/lib/utils";

/** Fixed-width header for the actions column. */
export function TableActionsHead({ className }: { className?: string }) {
  return (
    <TableHead className={cn("h-8 w-[4.5rem] shrink-0 text-left", className)}>
      Actions
    </TableHead>
  );
}

export function TableActionsCell({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <TableCell className={cn("w-[4.5rem] shrink-0 py-2 text-left align-middle", className)}>
      {children}
    </TableCell>
  );
}

/** Horizontal, non-wrapping action button group for table rows. */
export function TableRowActions({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("inline-flex flex-nowrap items-center justify-start gap-0.5", className)}>
      {children}
    </div>
  );
}

type TableActionButtonProps = {
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
  className?: string;
};

export function TableEditButton({
  onClick,
  disabled,
  loading,
  className,
}: TableActionButtonProps) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className={cn("h-8 w-8 shrink-0", className)}
      title="Edit"
      onClick={onClick}
      disabled={disabled || loading}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Pencil className="h-4 w-4" />}
      <span className="sr-only">Edit</span>
    </Button>
  );
}

export function TableDeleteButton({
  onClick,
  disabled,
  loading,
  className,
}: TableActionButtonProps) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className={cn(
        "h-8 w-8 shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive",
        className,
      )}
      title="Delete"
      onClick={onClick}
      disabled={disabled || loading}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
      <span className="sr-only">Delete</span>
    </Button>
  );
}
