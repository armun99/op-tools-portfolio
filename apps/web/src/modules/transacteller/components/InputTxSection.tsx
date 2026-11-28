import { useEffect, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  TableActionsCell,
  TableActionsHead,
  TableDeleteButton,
  TableRowActions,
} from "@/components/ui/table-actions";
import { Switch } from "@/components/ui/switch";
import { AddItemPanel } from "@/components/ui/add-item-panel";
import { WritePermissionGate } from "@/routes/_authed";
import {
  createInputWatchAddress,
  deleteInputWatchAddress,
  fetchInputTransfers,
  fetchInputWatchAddresses,
  updateInputWatchAddress,
} from "../api/inputTxFunctions";
import {
  INPUT_TX_NETWORKS,
  type InputTransferRow,
  type InputTxNetwork,
  type InputWatchAddressRow,
} from "../constants";

function explorerUrl(network: string, hash: string) {
  if (!hash || hash.includes("…") || hash.startsWith("enc:")) return null;
  switch (network) {
    case "ETH":
      return `https://etherscan.io/tx/${hash}`;
    case "BSC":
      return `https://bscscan.com/tx/${hash}`;
    case "ARB":
      return `https://arbiscan.io/tx/${hash}`;
    case "POL":
      return `https://polygonscan.com/tx/${hash}`;
    case "OP":
      return `https://optimistic.etherscan.io/tx/${hash}`;
    case "BASE":
      return `https://basescan.org/tx/${hash}`;
    case "AVAX":
      return `https://snowscan.xyz/tx/${hash}`;
    default:
      return null;
  }
}

export function InputTxSection() {
  const [watches, setWatches] = useState<InputWatchAddressRow[]>([]);
  const [transfers, setTransfers] = useState<InputTransferRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [network, setNetwork] = useState<InputTxNetwork>("ETH");
  const [address, setAddress] = useState("");
  const [label, setLabel] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [w, t] = await Promise.all([
        fetchInputWatchAddresses(),
        fetchInputTransfers({ data: { limit: 75 } }),
      ]);
      setWatches(w);
      setTransfers(t);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await createInputWatchAddress({
        data: { network, address: address.trim(), label: label.trim() },
      });
      setAddress("");
      setLabel("");
      toast.success("Hot wallet added to input watchlist");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(row: InputWatchAddressRow) {
    try {
      await updateInputWatchAddress({ data: { id: row.id, enabled: !row.enabled } });
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleDelete(id: number) {
    if (!window.confirm("Remove this hot wallet from input monitoring?")) return;
    try {
      await deleteInputWatchAddress({ data: { id } });
      toast.success("Removed");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="space-y-6" dir="ltr">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Monitoring input txs</h2>
          <p className="text-sm text-muted-foreground">
            Watch hot wallets for inbound transfers from senders not in the Address Book. Alerts go
            to Telegram like huge transfers.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          <span className="ml-2">Refresh</span>
        </Button>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <WritePermissionGate permission="route_transacteller_setting">
        <AddItemPanel title="Add hot wallet">
          <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => void handleAdd(e)}>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Network</label>
              <Select value={network} onValueChange={(v) => setNetwork(v as InputTxNetwork)}>
                <SelectTrigger className="w-[120px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INPUT_TX_NETWORKS.map((n) => (
                    <SelectItem key={n} value={n}>
                      {n}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1 min-w-[220px] flex-1">
              <label className="text-xs text-muted-foreground">Address</label>
              <Input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="0x…"
                required
              />
            </div>
            <div className="space-y-1 min-w-[160px]">
              <label className="text-xs text-muted-foreground">Name</label>
              <Input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Hot wallet label"
                required
              />
            </div>
            <Button type="submit" disabled={saving}>
              {saving ? "Adding…" : "Add"}
            </Button>
          </form>
        </AddItemPanel>
      </WritePermissionGate>

      <Card>
        <CardHeader className="pb-2">
          <h3 className="text-sm font-semibold">Watched hot wallets</h3>
        </CardHeader>
        <CardContent>
          {loading && watches.length === 0 ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Network</TableHead>
                  <TableHead>Address</TableHead>
                  <TableHead>Enabled</TableHead>
                  <TableActionsHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {watches.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                      No hot wallets yet — add one above.
                    </TableCell>
                  </TableRow>
                ) : (
                  watches.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell>{row.label}</TableCell>
                      <TableCell>
                        <Badge variant="secondary">{row.network}</Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs">{row.address}</TableCell>
                      <TableCell>
                        <WritePermissionGate
                          permission="route_transacteller_setting"
                          fallback={row.enabled ? "yes" : "no"}
                        >
                          <Switch
                            checked={row.enabled}
                            onCheckedChange={() => void handleToggle(row)}
                          />
                        </WritePermissionGate>
                      </TableCell>
                      <TableActionsCell>
                        <WritePermissionGate permission="route_transacteller_setting">
                          <TableRowActions>
                            <TableDeleteButton onClick={() => void handleDelete(row.id)} />
                          </TableRowActions>
                        </WritePermissionGate>
                      </TableActionsCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <h3 className="text-sm font-semibold">Unknown inbound transfers</h3>
          <p className="text-xs text-muted-foreground">
            Only senders not found in Address Book are stored and alerted.
          </p>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Network</TableHead>
                <TableHead>Hot wallet</TableHead>
                <TableHead>From</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Token</TableHead>
                <TableHead>Tx</TableHead>
                <TableHead>TG</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {transfers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                    No unknown inbound transfers yet.
                  </TableCell>
                </TableRow>
              ) : (
                transfers.map((row) => {
                  const url = explorerUrl(row.network, row.hash);
                  return (
                    <TableRow key={row.id}>
                      <TableCell className="text-xs whitespace-nowrap">
                        {row.createdAt
                          ? new Date(row.createdAt).toLocaleString()
                          : "—"}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">{row.network}</Badge>
                      </TableCell>
                      <TableCell>{row.watchedLabel || row.to}</TableCell>
                      <TableCell className="font-mono text-xs">{row.from}</TableCell>
                      <TableCell>{row.amount}</TableCell>
                      <TableCell>{row.tokenSymbol}</TableCell>
                      <TableCell className="font-mono text-xs">
                        {url ? (
                          <a
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-primary underline"
                          >
                            {row.hash.slice(0, 10)}…
                          </a>
                        ) : (
                          row.hash.slice(0, 14)
                        )}
                      </TableCell>
                      <TableCell>{row.sentToTelegram ? "✓" : "…"}</TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
