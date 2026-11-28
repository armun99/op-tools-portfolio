import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import {
  BALANCEGUARD_ASSET_TYPES,
  BALANCEGUARD_NETWORKS,
  NATIVE_DECIMALS,
  type BalanceGuardAssetType,
  type BalanceGuardNetwork,
  type BalanceMonitorRow,
} from "../constants";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type EditMonitorDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  row: BalanceMonitorRow | null;
  onSave: (input: {
    label: string;
    network: BalanceGuardNetwork;
    address: string;
    assetType: BalanceGuardAssetType;
    contractAddress: string | null;
    symbol: string;
    decimals: number;
    threshold: string;
    pollIntervalMs: number;
  }) => Promise<void>;
};

export function EditMonitorDialog({ open, onOpenChange, row, onSave }: EditMonitorDialogProps) {
  const [label, setLabel] = useState("");
  const [network, setNetwork] = useState<BalanceGuardNetwork>(BALANCEGUARD_NETWORKS[0]);
  const [address, setAddress] = useState("");
  const [assetType, setAssetType] = useState<BalanceGuardAssetType>("native");
  const [contractAddress, setContractAddress] = useState("");
  const [symbol, setSymbol] = useState("");
  const [decimals, setDecimals] = useState("18");
  const [threshold, setThreshold] = useState("");
  const [pollIntervalMs, setPollIntervalMs] = useState("300000");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isToken = assetType === "token";

  useEffect(() => {
    if (open && row) {
      setLabel(row.label);
      setNetwork(row.network as BalanceGuardNetwork);
      setAddress("");
      setAssetType(row.assetType);
      setContractAddress(row.contractAddress ?? "");
      setSymbol(row.symbol);
      setDecimals(String(row.decimals));
      setThreshold(row.threshold);
      setPollIntervalMs(String(row.pollIntervalMs));
      setError(null);
    }
  }, [open, row]);

  useEffect(() => {
    if (open && assetType === "native") {
      setDecimals(String(NATIVE_DECIMALS[network]));
    }
  }, [open, network, assetType]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedLabel = label.trim();
    const trimmedAddress = address.trim();
    const trimmedSymbol = symbol.trim();
    const trimmedThreshold = threshold.trim();

    if (!trimmedLabel || !trimmedAddress || !trimmedSymbol || !trimmedThreshold) {
      setError("Fill in label, full address, symbol, and threshold");
      return;
    }
    if (isToken && !contractAddress.trim()) {
      setError("Contract address is required for tokens");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave({
        label: trimmedLabel,
        network,
        address: trimmedAddress,
        assetType,
        contractAddress: isToken ? contractAddress.trim() : null,
        symbol: trimmedSymbol,
        decimals: Number(decimals),
        threshold: trimmedThreshold,
        pollIntervalMs: Number(pollIntervalMs),
      });
      onOpenChange(false);
    } catch (e) {
      setError(getErrorMessage(e, "Failed to save"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="ltr" className="text-left sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit monitor</DialogTitle>
          <DialogDescription>
            {row
              ? `Current address (masked): ${row.address} — enter the full new address to change it.`
              : "Update monitor settings."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Label" required />
          <Select value={network} onValueChange={(v) => setNetwork(v as BalanceGuardNetwork)}>
            <SelectTrigger dir="ltr">
              <SelectValue placeholder="Network" />
            </SelectTrigger>
            <SelectContent dir="ltr">
              {BALANCEGUARD_NETWORKS.map((n) => (
                <SelectItem key={n} value={n}>
                  {n}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Full wallet address"
            dir="ltr"
            required
          />
          <Select value={assetType} onValueChange={(v) => setAssetType(v as BalanceGuardAssetType)}>
            <SelectTrigger dir="ltr">
              <SelectValue placeholder="Asset type" />
            </SelectTrigger>
            <SelectContent dir="ltr">
              {BALANCEGUARD_ASSET_TYPES.map((t) => (
                <SelectItem key={t} value={t} className="capitalize">
                  {t === "native" ? "Native coin" : "Token"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {isToken && (
            <Input
              value={contractAddress}
              onChange={(e) => setContractAddress(e.target.value)}
              placeholder="Contract address"
              dir="ltr"
              required
            />
          )}
          <div className="grid grid-cols-2 gap-2">
            <Input value={symbol} onChange={(e) => setSymbol(e.target.value)} placeholder="Symbol" required />
            <Input
              value={decimals}
              onChange={(e) => setDecimals(e.target.value)}
              placeholder="Decimals"
              type="number"
              min={0}
              max={36}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              placeholder="Threshold"
              dir="ltr"
              required
            />
            <Input
              value={pollIntervalMs}
              onChange={(e) => setPollIntervalMs(e.target.value)}
              placeholder="Poll interval (ms)"
              type="number"
              min={60000}
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter className="gap-2 sm:justify-start">
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="animate-spin" />}
              Save
            </Button>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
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
