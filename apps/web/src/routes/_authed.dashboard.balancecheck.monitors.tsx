import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/ui";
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
import { Switch } from "@/components/ui/switch";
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
  TableEditButton,
  TableRowActions,
} from "@/components/ui/table-actions";
import { PermissionGate, WritePermissionGate } from "./_authed";
import { AddItemPanel } from "@/components/ui/add-item-panel";
import {
  BALANCEGUARD_ASSET_TYPES,
  BALANCEGUARD_NETWORKS,
  NATIVE_DECIMALS,
  createMonitor,
  deleteMonitor,
  fetchMonitors,
  updateMonitor,
  type BalanceGuardAssetType,
  type BalanceGuardNetwork,
  type BalanceMonitorRow,
} from "@/modules/balanceguard";
import { EditMonitorDialog } from "@/modules/balanceguard/components/EditMonitorDialog";

const ALL_NETWORKS = "all";

export const Route = createFileRoute("/_authed/dashboard/balancecheck/monitors")({
  head: () => ({ meta: [{ title: "BalanceGuard Monitors" }] }),
  component: Page,
});

function Page() {
  return (
    <PermissionGate permission="route_balance_check">
      <MonitorsPage />
    </PermissionGate>
  );
}

function NetworkSelect({
  value,
  onChange,
  includeAll,
  className,
  id,
}: {
  value: string;
  onChange: (value: string) => void;
  includeAll?: boolean;
  className?: string;
  id?: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} dir="ltr" className={className}>
        <SelectValue placeholder="Network" />
      </SelectTrigger>
      <SelectContent dir="ltr" side="bottom" align="start" position="popper">
        {includeAll && (
          <SelectItem value={ALL_NETWORKS} className="text-left">
            All networks
          </SelectItem>
        )}
        {BALANCEGUARD_NETWORKS.map((n) => (
          <SelectItem key={n} value={n} className="text-left">
            {n}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function MonitorsPage() {
  const [rows, setRows] = useState<BalanceMonitorRow[]>([]);
  const [filterNetwork, setFilterNetwork] = useState(ALL_NETWORKS);
  const [searchQuery, setSearchQuery] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [newNetwork, setNewNetwork] = useState<BalanceGuardNetwork>(BALANCEGUARD_NETWORKS[0]);
  const [newAssetType, setNewAssetType] = useState<BalanceGuardAssetType>("native");
  const [newContract, setNewContract] = useState("");
  const [newSymbol, setNewSymbol] = useState("");
  const [newDecimals, setNewDecimals] = useState(String(NATIVE_DECIMALS.TRX));
  const [newThreshold, setNewThreshold] = useState("");
  const [newPollMs, setNewPollMs] = useState("300000");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [editingRow, setEditingRow] = useState<BalanceMonitorRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const isToken = newAssetType === "token";

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const network = filterNetwork === ALL_NETWORKS ? undefined : filterNetwork;
      const data = await fetchMonitors({ data: { network } });
      setRows(data);
    } catch (e) {
      setError(getErrorMessage(e, "Failed to load monitors"));
    } finally {
      setLoading(false);
    }
  }, [filterNetwork]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setNewDecimals(String(NATIVE_DECIMALS[newNetwork]));
  }, [newNetwork]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (row) =>
        row.label.toLowerCase().includes(q) ||
        row.address.toLowerCase().includes(q) ||
        row.network.toLowerCase().includes(q) ||
        row.symbol.toLowerCase().includes(q) ||
        (row.contractAddress?.toLowerCase().includes(q) ?? false) ||
        String(row.id).includes(q),
    );
  }, [rows, searchQuery]);

  async function handleAdd(e: React.FormEvent): Promise<boolean> {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      await createMonitor({
        data: {
          label: newLabel.trim(),
          network: newNetwork,
          address: newAddress.trim(),
          assetType: newAssetType,
          contractAddress: isToken ? newContract.trim() : null,
          symbol: newSymbol.trim(),
          decimals: Number(newDecimals),
          threshold: newThreshold.trim(),
          pollIntervalMs: Number(newPollMs),
          enabled: true,
        },
      });
      setNewLabel("");
      setNewAddress("");
      setNewContract("");
      setNewSymbol("");
      setNewThreshold("");
      setSuccess("Monitor added. The worker picks it up within about a minute.");
      await load();
      return true;
    } catch (e) {
      setError(getErrorMessage(e, "Failed to add monitor"));
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleEnabled(row: BalanceMonitorRow, enabled: boolean) {
    setError(null);
    setSuccess(null);
    try {
      await updateMonitor({ data: { id: row.id, enabled } });
      setSuccess(enabled ? "Monitor enabled." : "Monitor disabled.");
      await load();
    } catch (e) {
      setError(getErrorMessage(e, "Failed to update monitor"));
    }
  }

  async function handleDelete(id: number) {
    if (!window.confirm("Delete this monitor?")) return;
    setDeletingId(id);
    setError(null);
    setSuccess(null);
    try {
      await deleteMonitor({ data: { id } });
      setSuccess("Monitor deleted.");
      await load();
    } catch (e) {
      setError(getErrorMessage(e, "Failed to delete"));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div dir="ltr" className="text-left">
      <PageHeader
        title="BalanceGuard"
        subtitle="Monitor wallet addresses with per-network threshold alerts"
      />

      {error && (
        <Alert variant="destructive" className="mb-3 py-2">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {success && (
        <Alert className="mb-3 border-emerald-500/40 bg-emerald-500/10 py-2 text-emerald-600 dark:text-emerald-400">
          <AlertDescription>{success}</AlertDescription>
        </Alert>
      )}

      <WritePermissionGate permission="route_balance_check">
        <AddItemPanel title="Add monitor" submitting={submitting} onSubmit={handleAdd}>
          <Input
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="Label (e.g. ETH Hot Wallet)"
            className="w-full"
            required
          />
          <NetworkSelect value={newNetwork} onChange={(v) => setNewNetwork(v as BalanceGuardNetwork)} className="w-full" />
          <Input
            value={newAddress}
            onChange={(e) => setNewAddress(e.target.value)}
            placeholder="Wallet address"
            dir="ltr"
            className="w-full"
            required
          />
          <Select
            value={newAssetType}
            onValueChange={(v) => setNewAssetType(v as BalanceGuardAssetType)}
          >
            <SelectTrigger dir="ltr" className="w-full">
              <SelectValue placeholder="Asset type" />
            </SelectTrigger>
            <SelectContent dir="ltr">
              {BALANCEGUARD_ASSET_TYPES.map((t) => (
                <SelectItem key={t} value={t} className="text-left capitalize">
                  {t === "native" ? "Native coin" : "Token"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {isToken && (
            <Input
              value={newContract}
              onChange={(e) => setNewContract(e.target.value)}
              placeholder="Contract / jetton / mint address"
              dir="ltr"
              className="w-full"
              required
            />
          )}
          <div className="grid w-full grid-cols-2 gap-2">
            <Input
              value={newSymbol}
              onChange={(e) => setNewSymbol(e.target.value)}
              placeholder="Symbol (e.g. USDT)"
              className="w-full"
              required
            />
            <Input
              value={newDecimals}
              onChange={(e) => setNewDecimals(e.target.value)}
              placeholder="Decimals"
              type="number"
              min={0}
              max={36}
              className="w-full"
              required
            />
          </div>
          <div className="grid w-full grid-cols-2 gap-2">
            <Input
              value={newThreshold}
              onChange={(e) => setNewThreshold(e.target.value)}
              placeholder="Threshold (alert when balance falls below)"
              dir="ltr"
              className="w-full"
              required
            />
            <Input
              value={newPollMs}
              onChange={(e) => setNewPollMs(e.target.value)}
              placeholder="Poll interval (ms)"
              type="number"
              min={60000}
              className="w-full"
            />
          </div>
        </AddItemPanel>
      </WritePermissionGate>

      <Card>
        <CardHeader className="p-4 pb-2">
          <div className="flex flex-wrap items-center gap-2">
            <NetworkSelect
              value={filterNetwork}
              onChange={setFilterNetwork}
              includeAll
              className="h-8 w-[140px]"
            />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search…"
              className="h-8 w-40"
            />
            <Button
              variant="ghost"
              size="sm"
              className="h-8 px-2"
              onClick={() => void load()}
              disabled={loading}
            >
              {loading ? <Loader2 className="animate-spin" /> : <RefreshCw />}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-4 pt-0">
          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : filteredRows.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {rows.length === 0 ? "No monitors yet." : "No results found."}
            </p>
          ) : (
            <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="h-8 w-10 text-left">#</TableHead>
                  <TableHead className="h-8 min-w-[5rem] text-left">Label</TableHead>
                  <TableHead className="h-8 w-16 text-left">Network</TableHead>
                  <TableHead className="h-8 min-w-[9rem] text-left">Wallet</TableHead>
                  <TableHead className="h-8 min-w-[8rem] text-left">Contract</TableHead>
                  <TableHead className="h-8 w-24 text-left">Asset</TableHead>
                  <TableHead className="h-8 w-24 text-left">Threshold</TableHead>
                  <TableHead className="h-8 w-14 text-left">On</TableHead>
                  <TableActionsHead className="h-8 w-20" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="py-2 text-left text-muted-foreground">{row.id}</TableCell>
                    <TableCell className="max-w-[8rem] truncate py-2 text-left font-medium" title={row.label}>
                      {row.label}
                    </TableCell>
                    <TableCell className="py-2 text-left">
                      <Badge variant="secondary" className="font-normal">
                        {row.network}
                      </Badge>
                    </TableCell>
                    <TableCell
                      className="max-w-[9rem] truncate py-2 text-left font-mono text-xs"
                      dir="ltr"
                      title={row.address}
                    >
                      {row.address}
                    </TableCell>
                    <TableCell
                      className="max-w-[8rem] truncate py-2 text-left font-mono text-xs text-muted-foreground"
                      dir="ltr"
                      title={row.contractAddress ?? undefined}
                    >
                      {row.contractAddress ?? "—"}
                    </TableCell>
                    <TableCell className="whitespace-nowrap py-2 text-left text-sm">
                      <span className="font-medium">{row.symbol}</span>
                      <span className="ml-1 text-xs text-muted-foreground">
                        {row.assetType === "token" ? "token" : "native"} · {row.decimals}d
                      </span>
                    </TableCell>
                    <TableCell
                      className="whitespace-nowrap py-2 text-left font-mono text-sm tabular-nums"
                      dir="ltr"
                    >
                      {row.threshold}
                    </TableCell>
                    <TableCell className="py-2 text-left">
                      <WritePermissionGate permission="route_balance_check">
                        <Switch
                          checked={row.enabled}
                          onCheckedChange={(checked) => void handleToggleEnabled(row, checked)}
                          aria-label={`Toggle ${row.label}`}
                        />
                      </WritePermissionGate>
                    </TableCell>
                    <TableActionsCell>
                      <WritePermissionGate permission="route_balance_check">
                        <TableRowActions>
                          <TableEditButton onClick={() => setEditingRow(row)} />
                          <TableDeleteButton
                            loading={deletingId === row.id}
                            onClick={() => void handleDelete(row.id)}
                          />
                        </TableRowActions>
                      </WritePermissionGate>
                    </TableActionsCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <EditMonitorDialog
        open={editingRow !== null}
        onOpenChange={(open) => {
          if (!open) setEditingRow(null);
        }}
        row={editingRow}
        onSave={async (input) => {
          if (!editingRow) return;
          setError(null);
          setSuccess(null);
          await updateMonitor({ data: { id: editingRow.id, ...input } });
          setSuccess("Monitor updated.");
          setEditingRow(null);
          await load();
        }}
      />
    </div>
  );
}

function getErrorMessage(e: unknown, fallback: string) {
  if (e && typeof e === "object" && "message" in e) {
    return String((e as { message: unknown }).message);
  }
  return fallback;
}
