import { createFileRoute } from "@tanstack/react-router";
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
import { PermissionGate, WritePermissionGate } from "./_authed";
import {
  SPECIAL_MONITOR_CATEGORIES,
  SPECIAL_MONITOR_CATEGORY_LABELS,
  categoryRequiresCycle2,
  categoryRequiresLabel,
  createSpecialMonitor,
  deleteSpecialMonitor,
  fetchSpecialMonitors,
  updateSpecialMonitorAddress,
  type SpecialMonitorCategory,
  type SpecialMonitorRow,
} from "@/modules/transacteller";
import { AddItemPanel } from "@/components/ui/add-item-panel";
import { EditAddressDialog } from "@/modules/transacteller/components/EditAddressDialog";

const ALL_CATEGORIES = "all";

export const Route = createFileRoute(
  "/_authed/dashboard/transactellersetting/special-monitors",
)({
  head: () => ({ meta: [{ title: "F Wallets" }] }),
  component: Page,
});

function Page() {
  return (
    <PermissionGate permission="route_transacteller_setting">
      <SpecialMonitorsPage />
    </PermissionGate>
  );
}

function CategorySelect({
  value,
  onChange,
  includeAll,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  includeAll?: boolean;
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger dir="ltr" className={className}>
        <SelectValue placeholder="Category" />
      </SelectTrigger>
      <SelectContent dir="ltr" side="bottom" align="start" position="popper">
        {includeAll && (
          <SelectItem value={ALL_CATEGORIES} className="text-left">
            All categories
          </SelectItem>
        )}
        {SPECIAL_MONITOR_CATEGORIES.map((c) => (
          <SelectItem key={c} value={c} className="text-left">
            {SPECIAL_MONITOR_CATEGORY_LABELS[c]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function SpecialMonitorsPage() {
  const [rows, setRows] = useState<SpecialMonitorRow[]>([]);
  const [filterCategory, setFilterCategory] = useState(ALL_CATEGORIES);
  const [searchQuery, setSearchQuery] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [newCategory, setNewCategory] = useState<SpecialMonitorCategory>("eth_collect");
  const [newLabel, setNewLabel] = useState("");
  const [newCycleMs, setNewCycleMs] = useState("190000");
  const [newCycleMs2, setNewCycleMs2] = useState("185000");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [editingRow, setEditingRow] = useState<SpecialMonitorRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const needsLabel = categoryRequiresLabel(newCategory);
  const needsCycle2 = categoryRequiresCycle2(newCategory);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const category = filterCategory === ALL_CATEGORIES ? undefined : filterCategory;
      const data = await fetchSpecialMonitors({ data: { category } });
      setRows(data as SpecialMonitorRow[]);
    } catch (e) {
      setError(getErrorMessage(e, "Failed to load"));
    } finally {
      setLoading(false);
    }
  }, [filterCategory]);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (row) =>
        row.address.toLowerCase().includes(q) ||
        row.network.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q) ||
        SPECIAL_MONITOR_CATEGORY_LABELS[row.category].includes(q) ||
        (row.label?.toLowerCase().includes(q) ?? false) ||
        String(row.id).includes(q),
    );
  }, [rows, searchQuery]);

  async function handleAdd(e: React.FormEvent): Promise<boolean> {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const cycleMs = Number(newCycleMs);
      const cycleMs2 = needsCycle2 ? Number(newCycleMs2) : undefined;
      await createSpecialMonitor({
        data: {
          address: newAddress.trim(),
          category: newCategory,
          label: needsLabel ? newLabel.trim() : null,
          cycleMs,
          cycleMs2,
        },
      });
      setNewAddress("");
      setNewLabel("");
      setSuccess("Address added. Restart the worker to apply.");
      await load();
      return true;
    } catch (e) {
      setError(getErrorMessage(e, "Failed to add"));
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateAddress(id: number, address: string) {
    setError(null);
    setSuccess(null);
    await updateSpecialMonitorAddress({ data: { id, address } });
    setSuccess("Address updated. Restart the worker to apply.");
    await load();
  }

  async function handleDelete(id: number) {
    if (!window.confirm("Delete this record?")) return;
    setDeletingId(id);
    setError(null);
    setSuccess(null);
    try {
      await deleteSpecialMonitor({ data: { id } });
      setSuccess("Deleted. Restart the worker to apply.");
      await load();
    } catch (e) {
      setError(getErrorMessage(e, "Failed to delete"));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div dir="ltr" className="text-left">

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

      <WritePermissionGate permission="route_transacteller_setting">
        <AddItemPanel
          title="Add F wallet"
          submitting={submitting}
          onSubmit={handleAdd}
          contentClassName="sm:max-w-lg"
        >
          <CategorySelect
            value={newCategory}
            onChange={(v) => setNewCategory(v as SpecialMonitorCategory)}
            className="w-full"
          />
          <Input
            value={newAddress}
            onChange={(e) => setNewAddress(e.target.value)}
            placeholder="Address"
            dir="ltr"
            className="w-full"
            required
          />
          {needsLabel && (
            <Input
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Label XRP"
              className="w-full"
              required
            />
          )}
          <Input
            value={newCycleMs}
            onChange={(e) => setNewCycleMs(e.target.value)}
            placeholder="cycle (ms)"
            dir="ltr"
            type="number"
            min={1000}
            className="w-full"
            required
          />
          {needsCycle2 && (
            <Input
              value={newCycleMs2}
              onChange={(e) => setNewCycleMs2(e.target.value)}
              placeholder="cycle 2 (ms)"
              dir="ltr"
              type="number"
              min={1000}
              className="w-full"
              required
            />
          )}
        </AddItemPanel>
      </WritePermissionGate>

      <Card>
        <CardHeader className="p-4 pb-2">
          <div className="flex flex-wrap items-center gap-2">
            <CategorySelect
              value={filterCategory}
              onChange={setFilterCategory}
              includeAll
              className="h-8 w-[180px]"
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
              {rows.length === 0 ? "No records yet." : "No results found."}
            </p>
          ) : (
            <Table className="table-fixed">
              <colgroup>
                <col className="w-12" />
                <col className="w-36" />
                <col className="w-16" />
                <col className="w-20" />
                <col />
                <col className="w-20" />
                <col className="w-20" />
                <col className="w-[4.5rem]" />
              </colgroup>
              <TableHeader>
                <TableRow>
                  <TableHead className="h-8 text-left">#</TableHead>
                  <TableHead className="h-8 text-left">Category</TableHead>
                  <TableHead className="h-8 text-left">Network</TableHead>
                  <TableHead className="h-8 text-left">Label</TableHead>
                  <TableHead className="h-8 text-left">Address</TableHead>
                  <TableHead className="h-8 text-left">cycle</TableHead>
                  <TableHead className="h-8 text-left">cycle 2</TableHead>
                  <TableActionsHead className="h-8" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="py-2 text-left text-muted-foreground">{row.id}</TableCell>
                    <TableCell className="py-2 text-left text-xs">
                      {SPECIAL_MONITOR_CATEGORY_LABELS[row.category]}
                    </TableCell>
                    <TableCell className="py-2 text-left">
                      <Badge variant="secondary" className="font-normal">
                        {row.network}
                      </Badge>
                    </TableCell>
                    <TableCell className="py-2 text-left text-xs text-muted-foreground">
                      {row.label ?? "—"}
                    </TableCell>
                    <TableCell className="py-2 text-left font-mono text-xs break-all" dir="ltr">
                      {row.address}
                    </TableCell>
                    <TableCell className="py-2 text-left font-mono text-xs" dir="ltr">
                      {row.cycleMs}
                    </TableCell>
                    <TableCell className="py-2 text-left font-mono text-xs" dir="ltr">
                      {row.cycleMs2 ?? "—"}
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
        showLabel={false}
        maskedAddress={editingRow?.address}
        onSave={async ({ address }) => {
          if (!editingRow) return;
          await handleUpdateAddress(editingRow.id, address);
          setEditingRow(null);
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
