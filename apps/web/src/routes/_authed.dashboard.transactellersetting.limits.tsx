import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
  createTransferLimit,
  deleteTransferLimit,
  fetchTransferLimits,
  updateTransferLimit,
  type TransferLimitRow,
} from "@/modules/transacteller";
import { AddItemPanel } from "@/components/ui/add-item-panel";
import { EditLimitDialog } from "@/modules/transacteller/components/EditLimitDialog";

export const Route = createFileRoute("/_authed/dashboard/transactellersetting/limits")({
  head: () => ({ meta: [{ title: "Transacteller limits" }] }),
  component: Page,
});

function Page() {
  return (
    <PermissionGate permission="route_transacteller_setting">
      <LimitsPage />
    </PermissionGate>
  );
}

function LimitsPage() {
  const [rows, setRows] = useState<TransferLimitRow[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [newSymbol, setNewSymbol] = useState("");
  const [newLimit, setNewLimit] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deletingSymbol, setDeletingSymbol] = useState<string | null>(null);
  const [editingRow, setEditingRow] = useState<TransferLimitRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchTransferLimits();
      setRows(data);
    } catch (e) {
      setError(getErrorMessage(e, "Failed to load limits"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (row) =>
        row.symbol.toLowerCase().includes(q) ||
        row.limitValue.includes(q),
    );
  }, [rows, searchQuery]);

  async function handleAdd(e: React.FormEvent): Promise<boolean> {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      await createTransferLimit({
        data: { symbol: newSymbol.trim(), limitValue: newLimit.trim() },
      });
      setNewSymbol("");
      setNewLimit("");
      setSuccess("Limit added successfully.");
      await load();
      return true;
    } catch (e) {
      setError(getErrorMessage(e, "Failed to add limit"));
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateLimit(symbol: string, limitValue: string) {
    setError(null);
    setSuccess(null);
    await updateTransferLimit({ data: { symbol, limitValue } });
    setSuccess("Limit updated.");
    await load();
  }

  async function handleDelete(symbol: string) {
    if (!window.confirm("Delete this limit?")) return;
    setDeletingSymbol(symbol);
    setError(null);
    setSuccess(null);
    try {
      await deleteTransferLimit({ data: { symbol } });
      setSuccess("Limit deleted.");
      await load();
    } catch (e) {
      setError(getErrorMessage(e, "Failed to delete limit"));
    } finally {
      setDeletingSymbol(null);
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
          title="Add new limit"
          submitting={submitting}
          onSubmit={handleAdd}
        >
          <Input
            value={newSymbol}
            onChange={(e) => setNewSymbol(e.target.value.toUpperCase())}
            placeholder="Symbol (e.g. USDT)"
            className="w-full uppercase"
            required
          />
          <Input
            value={newLimit}
            onChange={(e) => setNewLimit(e.target.value)}
            placeholder="Limit value"
            dir="ltr"
            inputMode="decimal"
            className="w-full"
            required
          />
        </AddItemPanel>
      </WritePermissionGate>

      <Card>
        <CardHeader className="p-4 pb-2">
          <div className="flex flex-wrap items-center gap-2">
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
              {rows.length === 0 ? "No limits yet." : "No results found."}
            </p>
          ) : (
            <Table className="table-fixed">
              <colgroup>
                <col className="w-32" />
                <col />
                <col className="w-[4.5rem]" />
              </colgroup>
              <TableHeader>
                <TableRow>
                  <TableHead className="h-8 text-left">Symbol</TableHead>
                  <TableHead className="h-8 text-left">Limit</TableHead>
                  <TableActionsHead className="h-8" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRows.map((row) => (
                  <TableRow key={row.symbol}>
                    <TableCell className="py-2 text-left font-medium">{row.symbol}</TableCell>
                    <TableCell className="py-2 text-left font-mono text-sm" dir="ltr">
                      {row.limitValue}
                    </TableCell>
                    <TableActionsCell>
                      <WritePermissionGate permission="route_transacteller_setting">
                        <TableRowActions>
                          <TableEditButton onClick={() => setEditingRow(row)} />
                          <TableDeleteButton
                            loading={deletingSymbol === row.symbol}
                            onClick={() => void handleDelete(row.symbol)}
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

      <EditLimitDialog
        open={editingRow !== null}
        onOpenChange={(open) => {
          if (!open) setEditingRow(null);
        }}
        symbol={editingRow?.symbol}
        currentValue={editingRow?.limitValue}
        onSave={async (limitValue) => {
          if (!editingRow) return;
          await handleUpdateLimit(editingRow.symbol, limitValue);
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
