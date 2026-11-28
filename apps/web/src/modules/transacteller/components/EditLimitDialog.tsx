import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

type EditLimitDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  symbol?: string;
  currentValue?: string;
  onSave: (limitValue: string) => Promise<void>;
};

export function EditLimitDialog({
  open,
  onOpenChange,
  symbol,
  currentValue,
  onSave,
}: EditLimitDialogProps) {
  const [limitValue, setLimitValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setLimitValue(currentValue ?? "");
      setError(null);
    }
  }, [open, currentValue]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = limitValue.trim();
    if (!trimmed) {
      setError("Limit value cannot be empty");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(trimmed);
      onOpenChange(false);
    } catch (e) {
      setError(getErrorMessage(e, "Failed to save limit"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="ltr" className="text-left sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit limit {symbol}</DialogTitle>
          <DialogDescription>
            Alert threshold for large transfers of this token.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <Input
            value={limitValue}
            onChange={(e) => setLimitValue(e.target.value)}
            placeholder="Limit value"
            dir="ltr"
            className="text-left"
            inputMode="decimal"
            autoFocus
            required
          />
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter className="gap-2 sm:justify-start">
            <Button type="submit" size="sm" disabled={saving}>
              {saving && <Loader2 className="animate-spin" />}
              Save
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function getErrorMessage(e: unknown, fallback: string) {
  if (e && typeof e === "object" && "message" in e) {
    return String((e as { message: unknown }).message);
  }
  return fallback;
}
