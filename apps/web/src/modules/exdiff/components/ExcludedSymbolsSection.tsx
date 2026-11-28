import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { AddItemPanel } from "@/components/ui/add-item-panel";
import { WritePermissionGate } from "@/routes/_authed";
import {
  EXDIFF_EXCLUDED_EXCHANGES,
  EXDIFF_EXCLUDED_EXCHANGE_LABELS,
  createExcludedSymbol,
  deleteExcludedSymbol,
  fetchExcludedSymbols,
  type ExdiffExcludedRow,
} from "@/modules/exdiff";

const ALL_EXCHANGES = "all";

export function ExcludedSymbolsSection() {
  const [rows, setRows] = useState<ExdiffExcludedRow[]>([]);
  const [filterExchange, setFilterExchange] = useState(ALL_EXCHANGES);
  const [searchQuery, setSearchQuery] = useState("");
  const [newExchange, setNewExchange] = useState<string>(EXDIFF_EXCLUDED_EXCHANGES[0]);
  const [newSymbol, setNewSymbol] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const exchange = filterExchange === ALL_EXCHANGES ? undefined : filterExchange;
      const data = await fetchExcludedSymbols({ data: { exchange } });
      setRows(data);
    } catch (e) {
      setError(getErrorMessage(e, "Failed to load excluded symbols"));
    } finally {
      setLoading(false);
    }
  }, [filterExchange]);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (row) =>
        row.symbol.toLowerCase().includes(q) ||
        row.exchange.toLowerCase().includes(q),
    );
  }, [rows, searchQuery]);

  async function handleAdd(e: React.FormEvent): Promise<boolean> {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      await createExcludedSymbol({
        data: {
          exchange: newExchange as (typeof EXDIFF_EXCLUDED_EXCHANGES)[number],
          symbol: newSymbol.trim().toUpperCase(),
        },
      });
      setNewSymbol("");
      setSuccess("Excluded symbol added.");
      await load();
      return true;
    } catch (e) {
      setError(getErrorMessage(e, "Failed to add"));
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: number) {
    if (!window.confirm("Remove this symbol from the excluded list?")) return;
    setDeletingId(id);
    setError(null);
    setSuccess(null);
    try {
      await deleteExcludedSymbol({ data: { id } });
      setSuccess("Deleted.");
      await load();
    } catch (e) {
      setError(getErrorMessage(e, "Failed to delete"));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <Card>
      <CardHeader className="p-4 pb-2">
        <CardTitle className="text-base">Excluded Symbols</CardTitle>
        <p className="text-xs text-muted-foreground">
          Symbols the worker ignores when fetching prices from each exchange
        </p>
      </CardHeader>
      <CardContent className="p-4 pt-0">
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

        <WritePermissionGate permission="route_exdiff_watcher">
          <AddItemPanel
            title="Add excluded symbol"
            submitting={submitting}
            onSubmit={handleAdd}
            className="mb-4"
          >
            <Select value={newExchange} onValueChange={setNewExchange}>
              <SelectTrigger dir="ltr" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent dir="ltr">
                {EXDIFF_EXCLUDED_EXCHANGES.map((ex) => (
                  <SelectItem key={ex} value={ex}>
                    {EXDIFF_EXCLUDED_EXCHANGE_LABELS[ex]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              value={newSymbol}
              onChange={(e) => setNewSymbol(e.target.value.toUpperCase())}
              placeholder="Symbol (BTC)"
              dir="ltr"
              className="w-full"
              required
            />
          </AddItemPanel>
        </WritePermissionGate>

        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Select value={filterExchange} onValueChange={setFilterExchange}>
            <SelectTrigger dir="ltr" className="h-8 w-[140px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent dir="ltr">
              <SelectItem value={ALL_EXCHANGES}>All exchanges</SelectItem>
              {EXDIFF_EXCLUDED_EXCHANGES.map((ex) => (
                <SelectItem key={ex} value={ex}>
                  {EXDIFF_EXCLUDED_EXCHANGE_LABELS[ex]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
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
          <span className="text-xs text-muted-foreground">{filteredRows.length} items</span>
        </div>

        {loading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : filteredRows.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {rows.length === 0 ? "No excluded symbols yet." : "No results found."}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-left">#</TableHead>
                <TableHead className="text-left">Exchange</TableHead>
                <TableHead className="text-left">Symbol</TableHead>
                <TableHead className="text-left">Date</TableHead>
                <TableActionsHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="text-muted-foreground">{row.id}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">
                      {EXDIFF_EXCLUDED_EXCHANGE_LABELS[
                        row.exchange as keyof typeof EXDIFF_EXCLUDED_EXCHANGE_LABELS
                      ] ?? row.exchange}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono" dir="ltr">
                    {row.symbol}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground" dir="ltr">
                    {new Date(row.created_at).toLocaleDateString("en-US")}
                  </TableCell>
                  <TableActionsCell>
                    <WritePermissionGate permission="route_exdiff_watcher">
                      <TableRowActions>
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
  );
}

function getErrorMessage(e: unknown, fallback: string) {
  if (e && typeof e === "object" && "message" in e) {
    return String((e as { message: unknown }).message);
  }
  return fallback;
}
