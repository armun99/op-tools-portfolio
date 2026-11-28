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
  createAddressBookEntry,
  deleteAddressBookEntry,
  fetchAddressBookEntries,
  updateAddressBookAddress,
  updateAddressBookLabel,
  type AddressBookRow,
} from "@/modules/transacteller";
import { AddItemPanel } from "@/components/ui/add-item-panel";
import { EditAddressBookDialog } from "@/modules/transacteller/components/EditAddressBookDialog";

export const Route = createFileRoute("/_authed/dashboard/transactellersetting/addressbook")({
  head: () => ({ meta: [{ title: "Transacteller address book" }] }),
  component: Page,
});

function Page() {
  return (
    <PermissionGate permission="route_transacteller_setting">
      <AddressBookPage />
    </PermissionGate>
  );
}

function AddressBookPage() {
  const [rows, setRows] = useState<AddressBookRow[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [editingRow, setEditingRow] = useState<AddressBookRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAddressBookEntries();
      setRows(data);
    } catch (e) {
      setError(getErrorMessage(e, "Failed to load address book"));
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
        row.label.toLowerCase().includes(q) ||
        row.address.toLowerCase().includes(q),
    );
  }, [rows, searchQuery]);

  async function handleAdd(e: React.FormEvent): Promise<boolean> {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      await createAddressBookEntry({
        data: { address: newAddress.trim(), label: newLabel.trim() },
      });
      setNewAddress("");
      setNewLabel("");
      setSuccess("Added to address book.");
      await load();
      return true;
    } catch (e) {
      setError(getErrorMessage(e, "Failed to add address"));
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveEdit(
    rowKey: string,
    currentLabel: string,
    data: { label: string; address: string },
  ) {
    setError(null);
    setSuccess(null);
    if (data.label !== currentLabel) {
      await updateAddressBookLabel({ data: { rowKey, label: data.label } });
    }
    if (data.address.trim()) {
      await updateAddressBookAddress({ data: { rowKey, address: data.address.trim() } });
    }
    setSuccess("Record updated.");
    await load();
  }

  async function handleDelete(rowKey: string) {
    if (!window.confirm("Delete this record?")) return;
    setDeletingKey(rowKey);
    setError(null);
    setSuccess(null);
    try {
      await deleteAddressBookEntry({ data: { rowKey } });
      setSuccess("Record deleted.");
      await load();
    } catch (e) {
      setError(getErrorMessage(e, "Failed to delete record"));
    } finally {
      setDeletingKey(null);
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
          title="Add to address book"
          submitting={submitting}
          onSubmit={handleAdd}
        >
          <Input
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="Label (e.g. Main wallet)"
            className="w-full"
            required
          />
          <Input
            value={newAddress}
            onChange={(e) => setNewAddress(e.target.value)}
            placeholder="Wallet address"
            dir="ltr"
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
              {rows.length === 0 ? "Address book is empty." : "No results found."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="h-8 min-w-[140px] text-left">Label</TableHead>
                    <TableHead className="h-8 min-w-[220px] text-left">Address</TableHead>
                    <TableActionsHead className="h-8" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRows.map((row, index) => (
                    <TableRow key={row.rowKey || `${row.label}-${index}`}>
                      <TableCell className="py-2 text-left font-medium">{row.label}</TableCell>
                      <TableCell className="max-w-md py-2 text-left font-mono text-xs break-all" dir="ltr">
                        {row.address}
                      </TableCell>
                      <TableActionsCell>
                        <WritePermissionGate permission="route_transacteller_setting">
                          <TableRowActions>
                            <TableEditButton onClick={() => setEditingRow(row)} />
                            <TableDeleteButton
                              loading={deletingKey === row.rowKey}
                              onClick={() => void handleDelete(row.rowKey)}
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

      <EditAddressBookDialog
        open={editingRow !== null}
        onOpenChange={(open) => {
          if (!open) setEditingRow(null);
        }}
        initialLabel={editingRow?.label}
        maskedAddress={editingRow?.address}
        onSave={async (data) => {
          if (!editingRow) return;
          await handleSaveEdit(editingRow.rowKey, editingRow.label, data);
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
