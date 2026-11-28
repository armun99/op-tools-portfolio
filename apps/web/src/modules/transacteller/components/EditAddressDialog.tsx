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
import { Label } from "@/components/ui/label";

type EditAddressDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When true (default), show name field for monitoring addresses */
  showLabel?: boolean;
  initialLabel?: string;
  maskedAddress?: string;
  onSave: (data: { label?: string; address: string }) => Promise<void>;
};

export function EditAddressDialog({
  open,
  onOpenChange,
  showLabel = true,
  initialLabel,
  maskedAddress,
  onSave,
}: EditAddressDialogProps) {
  const [label, setLabel] = useState("");
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setLabel(initialLabel ?? "");
      setAddress("");
      setError(null);
    }
  }, [open, initialLabel]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedLabel = label.trim();
    const trimmedAddress = address.trim();

    if (showLabel && !trimmedLabel) {
      setError("Name cannot be empty");
      return;
    }
    if (!showLabel && !trimmedAddress) {
      setError("Address cannot be empty");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave({
        ...(showLabel ? { label: trimmedLabel } : {}),
        address: trimmedAddress,
      });
      onOpenChange(false);
    } catch (e) {
      setError(getErrorMessage(e, "Failed to save address"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="ltr" className="text-left sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit address</DialogTitle>
          <DialogDescription>
            {showLabel
              ? "Update the display name and optionally replace the wallet address."
              : "The new address will be encrypted and stored in the database."}
            {maskedAddress && (
              <>
                {" "}
                Current address:{" "}
                <span className="font-mono" dir="ltr">
                  {maskedAddress}
                </span>
              </>
            )}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          {showLabel && (
            <div className="space-y-1.5">
              <Label htmlFor="monitor-label">Name</Label>
              <Input
                id="monitor-label"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Hot wallet ETH-H"
                autoFocus
                required
              />
            </div>
          )}
          <div className="space-y-1.5">
            {showLabel ? (
              <Label htmlFor="monitor-address">New address (optional)</Label>
            ) : null}
            <Input
              id="monitor-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder={showLabel ? "Only if changing the address" : "New address"}
              dir="ltr"
              className="font-mono text-left"
              autoFocus={!showLabel}
              required={!showLabel}
            />
          </div>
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
