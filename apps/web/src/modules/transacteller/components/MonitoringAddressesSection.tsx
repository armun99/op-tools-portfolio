import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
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
  TableEditButton,
  TableRowActions,
} from "@/components/ui/table-actions";
import { WritePermissionGate } from "@/routes/_authed";
import { MONITORING_NETWORKS, normalizeNetwork } from "@/modules/transacteller";
import { AddItemPanel } from "@/components/ui/add-item-panel";
import { EditAddressDialog } from "@/modules/transacteller/components/EditAddressDialog";

const ALL_NETWORKS = "all";
const NETWORK_DATALIST_ID = "transacteller-network-suggestions";

type AddressRow = {
  id: number;
  label: string;
  address: string;
  network: string;
};

type MonitoringAddressesApi = {
  fetch: (input: { data: { network?: string } }) => Promise<AddressRow[]>;
  create: (input: {
    data: { address: string; network: string; label: string };
  }) => Promise<unknown>;
  update: (input: {
    data: { id: number; address?: string; label?: string };
  }) => Promise<unknown>;
  delete: (input: { data: { id: number } }) => Promise<unknown>;
};

type MonitoringAddressesSectionProps = {
  title?: string;
  description?: string;
  api: MonitoringAddressesApi;
};

/** Filter-only select (includes All + suggestions + networks already in use). */
function NetworkFilterSelect({
  value,
  onChange,
  extraNetworks,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  extraNetworks: string[];
  className?: string;
}) {
  const options = useMemo(() => {
    const set = new Set<string>([...MONITORING_NETWORKS, ...extraNetworks.map(normalizeNetwork)]);
    return Array.from(set).filter(Boolean).sort((a, b) => a.localeCompare(b));
  }, [extraNetworks]);

  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger dir="ltr" className={className}>
        <SelectValue placeholder="Network" />
      </SelectTrigger>
      <SelectContent dir="ltr" side="bottom" align="start" position="popper">
        <SelectItem value={ALL_NETWORKS} className="text-left">
          All networks
        </SelectItem>
        {options.map((n) => (
          <SelectItem key={n} value={n} className="text-left">
            {n}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Free-text network with suggested dropdown (datalist). */
function NetworkCombobox({
  value,
  onChange,
  className,
  required,
}: {
  value: string;
  onChange: (value: string) => void;
  className?: string;
  required?: boolean;
}) {
  return (
    <div className={className}>
      <Input
        list={NETWORK_DATALIST_ID}
        value={value}
        onChange={(e) => onChange(e.target.value.toUpperCase())}
        placeholder="Network (pick or type, e.g. DASH)"
        dir="ltr"
        className="w-full font-mono uppercase"
        required={required}
        autoComplete="off"
      />
      <datalist id={NETWORK_DATALIST_ID}>
        {MONITORING_NETWORKS.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      <p className="mt-1 text-xs text-muted-foreground">
        Pick from suggestions or type any network code
      </p>
    </div>
  );
}

export function MonitoringAddressesSection({
  title,
  description,
  api,
}: MonitoringAddressesSectionProps) {
  const [rows, setRows] = useState<AddressRow[]>([]);
  const [filterNetwork, setFilterNetwork] = useState(ALL_NETWORKS);
  const [searchQuery, setSearchQuery] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [newNetwork, setNewNetwork] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [editingRow, setEditingRow] = useState<AddressRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const networksInUse = useMemo(
    () => Array.from(new Set(rows.map((r) => normalizeNetwork(r.network)).filter(Boolean))),
    [rows],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const network = filterNetwork === ALL_NETWORKS ? undefined : filterNetwork;
      const data = await api.fetch({ data: { network } });
      setRows(data);
    } catch (e) {
      setError(getErrorMessage(e, "Failed to load addresses"));
    } finally {
      setLoading(false);
    }
  }, [api, filterNetwork]);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (row) =>
        row.label.toLowerCase().includes(q) ||
        row.address.toLowerCase().includes(q) ||
        row.network.toLowerCase().includes(q) ||
        String(row.id).includes(q),
    );
  }, [rows, searchQuery]);

  async function handleAdd(e: React.FormEvent): Promise<boolean> {
    e.preventDefault();
    const network = normalizeNetwork(newNetwork);
    if (!network) {
      setError("Network is required");
      return false;
    }
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      await api.create({
        data: {
          address: newAddress.trim(),
          network,
          label: newLabel.trim(),
        },
      });
      setNewAddress("");
      setNewLabel("");
      setNewNetwork("");
      setSuccess("Address added successfully.");
      await load();
      return true;
    } catch (e) {
      setError(getErrorMessage(e, "Failed to add address"));
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateAddress(
    id: number,
    data: { label: string; address: string },
  ) {
    setError(null);
    setSuccess(null);
    const payload: { id: number; address?: string; label: string } = {
      id,
      label: data.label,
    };
    if (data.address.trim()) {
      payload.address = data.address.trim();
    }
    await api.update({ data: payload });
    setSuccess("Address updated.");
    await load();
  }

  async function handleDelete(id: number) {
    if (!window.confirm("Delete this address?")) return;
    setDeletingId(id);
    setError(null);
    setSuccess(null);
    try {
      await api.delete({ data: { id } });
      setSuccess("Address deleted.");
      await load();
    } catch (e) {
      setError(getErrorMessage(e, "Failed to delete address"));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <section className="space-y-3">
      {title && (
        <div>
          <h2 className="text-base font-semibold">{title}</h2>
          {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
        </div>
      )}

      {error && (
        <Alert variant="destructive" className="py-2">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {success && (
        <Alert className="border-emerald-500/40 bg-emerald-500/10 py-2 text-emerald-600 dark:text-emerald-400">
          <AlertDescription>{success}</AlertDescription>
        </Alert>
      )}

      <WritePermissionGate permission="route_transacteller_setting">
        <AddItemPanel title="Add new address" submitting={submitting} onSubmit={handleAdd}>
          <Input
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="Name (e.g. Hot wallet ETH-H)"
            className="w-full"
            required
          />
          <Input
            value={newAddress}
            onChange={(e) => setNewAddress(e.target.value)}
            placeholder="Wallet address"
            dir="ltr"
            className="w-full font-mono"
            required
          />
          <NetworkCombobox value={newNetwork} onChange={setNewNetwork} className="w-full" required />
        </AddItemPanel>
      </WritePermissionGate>

      <Card>
        <CardHeader className="p-4 pb-2">
          <div className="flex flex-wrap items-center gap-2">
            <NetworkFilterSelect
              value={filterNetwork}
              onChange={setFilterNetwork}
              extraNetworks={networksInUse}
              className="h-8 w-[140px]"
            />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search…"
              className="h-8 w-36"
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
              {rows.length === 0 ? "No addresses yet." : "No results found."}
            </p>
          ) : (
            <Table className="table-fixed">
              <colgroup>
                <col className="w-14" />
                <col className="w-36" />
                <col className="w-24" />
                <col />
                <col className="w-[4.5rem]" />
              </colgroup>
              <TableHeader>
                <TableRow>
                  <TableHead className="h-8 text-left">#</TableHead>
                  <TableHead className="h-8 text-left">Name</TableHead>
                  <TableHead className="h-8 text-left">Network</TableHead>
                  <TableHead className="h-8 text-left">Address</TableHead>
                  <TableActionsHead className="h-8" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="py-2 text-left text-muted-foreground">{row.id}</TableCell>
                    <TableCell className="py-2 text-left font-medium">
                      {row.label || <span className="text-muted-foreground">—</span>}
                    </TableCell>
                    <TableCell className="py-2 text-left">
                      <Badge variant="secondary" className="font-normal">
                        {row.network}
                      </Badge>
                    </TableCell>
                    <TableCell className="break-all py-2 text-left font-mono text-xs" dir="ltr">
                      {row.address}
                    </TableCell>
                    <TableActionsCell>
                      <WritePermissionGate permission="route_transacteller_setting">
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
          )}
        </CardContent>
      </Card>

      <EditAddressDialog
        open={editingRow !== null}
        onOpenChange={(open) => {
          if (!open) setEditingRow(null);
        }}
        initialLabel={editingRow?.label}
        maskedAddress={editingRow?.address}
        onSave={async (data) => {
          if (!editingRow) return;
          await handleUpdateAddress(editingRow.id, {
            label: data.label ?? editingRow.label,
            address: data.address,
          });
          setEditingRow(null);
        }}
      />
    </section>
  );
}

function getErrorMessage(e: unknown, fallback: string) {
  if (e && typeof e === "object" && "message" in e) {
    return String((e as { message: unknown }).message);
  }
  return fallback;
}
