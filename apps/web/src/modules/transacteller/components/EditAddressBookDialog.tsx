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

type EditAddressBookDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialLabel?: string;
  maskedAddress?: string;
  onSave: (data: { label: string; address: string }) => Promise<void>;
};

export function EditAddressBookDialog({
  open,
  onOpenChange,
  initialLabel,
  maskedAddress,
  onSave,
}: EditAddressBookDialogProps) {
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
    if (!trimmedLabel) {
      setError("Label cannot be empty");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave({ label: trimmedLabel, address: trimmedAddress });
      onOpenChange(false);
    } catch (e) {
      setError(getErrorMessage(e, "Failed to save"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="ltr" className="text-left sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit address book</DialogTitle>
          <DialogDescription>
            Enter the label and optional new address. Addresses are encrypted in the database.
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
          <div className="space-y-1.5">
            <Label htmlFor="addressbook-label">Label</Label>
            <Input
              id="addressbook-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Display name"
              autoFocus
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="addressbook-address">New address (optional)</Label>
            <Input
              id="addressbook-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Only if changing the address"
              dir="ltr"
              className="font-mono text-left"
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
