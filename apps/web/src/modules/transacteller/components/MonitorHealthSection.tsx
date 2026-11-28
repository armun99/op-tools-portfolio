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
  fetchMonitorHealth,
  MONITOR_HEALTH_NETWORKS,
  type MonitorHealthRow,
  type MonitorHealthStatus,
} from "@/modules/transacteller";

const ALL = "all";

const STATUS_LABEL: Record<MonitorHealthStatus, string> = {
  ok: "OK",
  warning: "Warning",
  error: "Error",
  unknown: "Never checked",
};

function statusVariant(status: MonitorHealthStatus) {
  switch (status) {
    case "ok":
      return "default" as const;
    case "warning":
      return "secondary" as const;
    case "error":
      return "destructive" as const;
    default:
      return "outline" as const;
  }
}

function formatWhen(iso: string | null) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString();
}

export function MonitorHealthSection() {
  const [rows, setRows] = useState<MonitorHealthRow[]>([]);
  const [uncoveredCount, setUncoveredCount] = useState(0);
  const [filterNetwork, setFilterNetwork] = useState(ALL);
  const [filterStatus, setFilterStatus] = useState(ALL);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchMonitorHealth();
      setRows(data.rows);
      setUncoveredCount(data.uncovered.length);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load monitor health");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (filterNetwork !== ALL && row.network !== filterNetwork) return false;
      if (filterStatus !== ALL && row.status !== filterStatus) return false;
      if (!q) return true;
      return (
        row.network.toLowerCase().includes(q) ||
        row.checkerLabel.toLowerCase().includes(q) ||
        row.addressLabel.toLowerCase().includes(q) ||
        row.maskedAddress.toLowerCase().includes(q) ||
        String(row.addressId).includes(q) ||
        (row.lastErrorMessage || "").toLowerCase().includes(q)
      );
    });
  }, [rows, filterNetwork, filterStatus, search]);

  const summary = useMemo(() => {
    const counts = { ok: 0, warning: 0, error: 0, unknown: 0 };
    for (const row of rows) counts[row.status] += 1;
    return counts;
  }, [rows]);

  return (
    <section className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Per-address checker status from the Transacteller worker. Green = last check succeeded
        recently; red = repeated failures or decrypt errors.
      </p>

      {error && (
        <Alert variant="destructive" className="py-2">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap gap-2 text-sm">
        <Badge variant="default">OK {summary.ok}</Badge>
        <Badge variant="secondary">Warning {summary.warning}</Badge>
        <Badge variant="destructive">Error {summary.error}</Badge>
        <Badge variant="outline">Never checked {summary.unknown + uncoveredCount}</Badge>
      </div>

      <Card>
        <CardHeader className="p-4 pb-2">
          <div className="flex flex-wrap items-center gap-2">
            <Select value={filterNetwork} onValueChange={setFilterNetwork}>
              <SelectTrigger className="h-8 w-[130px]" dir="ltr">
                <SelectValue placeholder="Network" />
              </SelectTrigger>
              <SelectContent dir="ltr">
                <SelectItem value={ALL}>All networks</SelectItem>
                {MONITOR_HEALTH_NETWORKS.map((n) => (
                  <SelectItem key={n} value={n}>
                    {n}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="h-8 w-[130px]" dir="ltr">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent dir="ltr">
                <SelectItem value={ALL}>All statuses</SelectItem>
                <SelectItem value="ok">OK</SelectItem>
                <SelectItem value="warning">Warning</SelectItem>
                <SelectItem value="error">Error</SelectItem>
                <SelectItem value="unknown">Never checked</SelectItem>
              </SelectContent>
            </Select>
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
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
          ) : filtered.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {rows.length === 0
                ? "No health data yet — wait for Transacteller to complete a monitoring cycle."
                : "No results match your filters."}
            </p>
          ) : (
            <Table className="table-fixed text-sm">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-20">Status</TableHead>
                  <TableHead className="w-16">Net</TableHead>
                  <TableHead className="w-32">Checker</TableHead>
                  <TableHead className="w-28">Name</TableHead>
                  <TableHead>Address</TableHead>
                  <TableHead className="w-36">Last OK</TableHead>
                  <TableHead className="w-36">Last error</TableHead>
                  <TableHead>Error</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((row) => (
                  <TableRow key={`${row.addressId}-${row.checker}`}>
                    <TableCell>
                      <Badge variant={statusVariant(row.status)}>{STATUS_LABEL[row.status]}</Badge>
                    </TableCell>
                    <TableCell>{row.network}</TableCell>
                    <TableCell className="text-xs">{row.checkerLabel}</TableCell>
                    <TableCell className="truncate">
                      {row.addressLabel || <span className="text-muted-foreground">—</span>}
                    </TableCell>
                    <TableCell className="font-mono text-xs" dir="ltr">
                      #{row.addressId} {row.maskedAddress}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatWhen(row.lastSuccessAt)}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatWhen(row.lastErrorAt)}
                    </TableCell>
                    <TableCell className="break-all text-xs text-destructive">
                      {row.lastErrorMessage || "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
