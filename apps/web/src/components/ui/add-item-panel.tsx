import { Loader2, Plus } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type AddItemPanelProps = {
  title?: string;
  submitting?: boolean;
  onSubmit: (e: React.FormEvent) => void | Promise<void | boolean>;
  onClose?: () => void;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
};

export function AddItemPanel({
  title = "Add new item",
  submitting = false,
  onSubmit,
  onClose,
  children,
  className,
  contentClassName,
}: AddItemPanelProps) {
  const [open, setOpen] = useState(false);

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) onClose?.();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const result = await onSubmit(e);
    if (result !== false) handleOpenChange(false);
  }

  return (
    <>
      <div className={cn("mb-4", className)}>
        <Button type="button" size="sm" onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" />
          Add
        </Button>
      </div>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent dir="ltr" className={cn("sm:max-w-md", contentClassName)}>
          <form onSubmit={(e) => void handleSubmit(e)}>
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 py-4">{children}</div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleOpenChange(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Add
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
