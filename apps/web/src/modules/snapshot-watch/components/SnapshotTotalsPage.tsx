import { useCallback, useEffect, useState } from "react";
import { Button, Card, Spinner } from "@/components/ui";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { fetchSnapshotRuns, fetchSnapshotTotals } from "../api/functions";
import type { SnapshotTotalsRow, SnapshotWatchRun } from "../types";

function formatAmount(n: number) {
  if (!Number.isFinite(n)) return "—";
  const abs = Math.abs(n);
  const digits = abs >= 1000 ? 2 : abs >= 1 ? 4 : 6;
  return n.toLocaleString(undefined, {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  });
}

function formatRunOption(run: SnapshotWatchRun, indexFromLatest: number) {
  const when = run.finishedAt
    ? new Date(run.finishedAt).toLocaleString()
    : new Date(run.startedAt).toLocaleString();
  const label =
    indexFromLatest === 0
      ? "Latest"
      : indexFromLatest === 1
        ? "Previous"
        : `#${run.id}`;
  return `${label} · #${run.id} · ${when}`;
}

export function SnapshotTotalsPage() {
  const [runs, setRuns] = useState<SnapshotWatchRun[]>([]);
  const [runId, setRunId] = useState<number | null>(null);
  const [rows, setRows] = useState<SnapshotTotalsRow[]>([]);
  const [activeRun, setActiveRun] = useState<SnapshotWatchRun | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (selectedRunId?: number | null) => {
    setLoading(true);
    setError(null);
    try {
      const runList = await fetchSnapshotRuns({
        data: { limit: 30, kind: "report", status: "done" },
      });
      setRuns(runList);
      const preferred =
        selectedRunId != null && runList.some((r) => r.id === selectedRunId)
          ? selectedRunId
          : runList[0]?.id ?? null;
      setRunId(preferred);
      const totals = await fetchSnapshotTotals({
        data: { runId: preferred },
      });
      setRows(totals.rows ?? []);
      setActiveRun(totals.run);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setRows([]);
      setActiveRun(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Sum of each currency across all wallets in one snapshot cycle. Symbols
        like <span className="text-foreground">USDT0</span> roll into{" "}
        <span className="text-foreground font-medium">USDT</span>; WETH into ETH.
      </p>

      <Card className="p-4 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5 min-w-[240px]">
            <div className="text-sm font-medium">Snapshot cycle</div>
            <Select
              value={runId != null ? String(runId) : undefined}
              onValueChange={(v) => {
                const id = Number(v);
                setRunId(id);
                void load(id);
              }}
              disabled={!runs.length || loading}
            >
              <SelectTrigger className="w-full sm:w-[360px]">
                <SelectValue placeholder="Select a completed run" />
              </SelectTrigger>
              <SelectContent>
                {runs.map((run, idx) => (
                  <SelectItem key={run.id} value={String(run.id)}>
                    {formatRunOption(run, idx)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => void load(runId)}
            disabled={loading}
          >
            Refresh
          </Button>
        </div>

        {activeRun ? (
          <div className="text-sm text-muted-foreground">
            Run #{activeRun.id}
            {activeRun.finishedAt
              ? ` · ${new Date(activeRun.finishedAt).toLocaleString()}`
              : null}
            {" · "}
            {activeRun.okCount} ok / {activeRun.errorCount} err
          </div>
        ) : !loading ? (
          <div className="text-sm text-muted-foreground">No completed runs yet</div>
        ) : null}

        {error ? (
          <div className="text-sm text-destructive">{error}</div>
        ) : null}

        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground py-8">
            <Spinner className="size-4" /> Loading totals…
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Asset</th>
                  <th className="py-2 pr-3 font-medium text-right">Total</th>
                  <th className="py-2 pr-3 font-medium text-right">Wallets</th>
                  <th className="py-2 pr-3 font-medium">Networks</th>
                  <th className="py-2 font-medium">Includes</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-8 text-center text-muted-foreground"
                    >
                      No balances in this run
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr key={row.asset} className="border-b border-border/60">
                      <td className="py-2.5 pr-3 font-medium">{row.asset}</td>
                      <td className="py-2.5 pr-3 text-right tabular-nums">
                        {formatAmount(row.total)}
                      </td>
                      <td className="py-2.5 pr-3 text-right tabular-nums">
                        {row.walletCount}
                      </td>
                      <td className="py-2.5 pr-3 text-muted-foreground">
                        {row.networks.join(", ") || "—"}
                      </td>
                      <td className="py-2.5 text-muted-foreground">
                        {row.includedSymbols.length > 1
                          ? row.includedSymbols.join(", ")
                          : "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
