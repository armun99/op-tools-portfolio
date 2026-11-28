import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { Alert, Button, Card, Input, Spinner } from "@/components/ui";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  createSnapshotAddress,
  deleteSnapshotAddress,
  fetchSnapshotAddresses,
  fetchSnapshotDiff,
  fetchSnapshotRuns,
  fetchSnapshotWatchMeta,
  triggerSnapshotRun,
  updateSnapshotAddress,
} from "../api/functions";
import { SNAPSHOT_WATCH_NETWORKS, type SnapshotWatchNetwork } from "../constants";
import type {
  DiffDirection,
  SnapshotDiffResult,
  SnapshotDiffRow,
  SnapshotWatchAddress,
  SnapshotWatchRun,
} from "../types";

/** Official USDT contract address prefixes (uniqueAssetName collision tags). */
const OFFICIAL_USDT_TAGS = new Set([
  "DAC17F", // ETH
  "55D398", // BSC
  "C2132D", // POL
  "FD086B", // ARB
  "94B008", // OP
  "970223", // AVAX
  "FDE4C9", // BASE
  "049D68", // FTM
]);

/** Match Totals aliases — do not treat spam USDT-<hex> as USDT. */
function assetMatchesFilter(rowAsset: string, filter: string) {
  if (filter === "ALL") return true;
  const raw = String(rowAsset || "").trim().toUpperCase();
  const want = filter.toUpperCase();
  if (raw === want) return true;

  if (want === "USDT") {
    if (
      raw === "USDT0" ||
      raw === "USD0" ||
      raw === "BSC-USD" ||
      raw === "USD₮" ||
      raw === "USDT.E" ||
      raw === "USDTE"
    ) {
      return true;
    }
    const m = raw.match(/^USDT-([A-F0-9]{4,8})$/);
    if (m) return OFFICIAL_USDT_TAGS.has(m[1].slice(0, 6));
    return raw === "USDT" || raw.startsWith("USDT0");
  }
  if (want === "USDC") {
    return raw === "USDC" || raw === "USDC0" || raw === "USDC.E" || raw === "USDCE";
  }
  if (want === "ETH") return raw === "ETH" || raw === "WETH";
  if (want === "BTC") return raw === "BTC";

  const base = raw.split("-")[0];
  return base === want;
}

function preferredFilterAssets(assets: string[]) {
  const rank = (s: string) =>
    ({ USDT: 0, USDC: 1, BTC: 2, ETH: 3, BNB: 4 }[s] ?? 50);
  return [...assets].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

function formatAmount(n: number | null | undefined) {
  if (n == null || !Number.isFinite(n)) return "—";
  return n.toLocaleString("en-US", { maximumFractionDigits: 8 });
}

function formatDelta(n: number | null | undefined) {
  if (n == null || !Number.isFinite(n)) return "—";
  const sign = n > 0 ? "+" : "";
  return `${sign}${n.toLocaleString("en-US", { maximumFractionDigits: 6 })}`;
}

function directionClass(dir: DiffDirection) {
  if (dir === "up") return "text-emerald-600 font-medium";
  if (dir === "down" || dir === "missing") return "text-red-600 font-medium";
  if (dir === "new") return "text-sky-600 font-medium";
  return "text-muted-foreground";
}

function directionLabel(dir: DiffDirection) {
  switch (dir) {
    case "up":
      return "↑ up";
    case "down":
      return "↓ down";
    case "flat":
      return "— flat";
    case "new":
      return "new";
    case "missing":
      return "missing";
    default:
      return "—";
  }
}

function shortAddr(addr: string) {
  if (addr.length <= 16) return addr;
  return `${addr.slice(0, 8)}…${addr.slice(-6)}`;
}

function formatRunOption(run: SnapshotWatchRun, indexFromLatest: number) {
  const when = run.finishedAt
    ? new Date(run.finishedAt).toLocaleString()
    : new Date(run.startedAt).toLocaleString();
  const ago =
    indexFromLatest === 0
      ? "latest"
      : indexFromLatest === 1
        ? "1 cycle ago"
        : `${indexFromLatest} cycles ago`;
  return `#${run.id} · ${ago} · ${when} · ${run.okCount} ok / ${run.errorCount} err`;
}

export function SnapshotWatchPage() {
  const { hasWritePermission } = useAuth();
  const canWrite = hasWritePermission("route_snapshot_watch");

  const [addresses, setAddresses] = useState<SnapshotWatchAddress[]>([]);
  const [runs, setRuns] = useState<SnapshotWatchRun[]>([]);
  const [diff, setDiff] = useState<SnapshotDiffResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [changesOnly, setChangesOnly] = useState(false);
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);

  /** null until first load sets latest pair */
  const [currentRunId, setCurrentRunId] = useState<number | null>(null);
  const [previousRunId, setPreviousRunId] = useState<number | null>(null);
  const [cycleReady, setCycleReady] = useState(false);

  const [network, setNetwork] = useState<SnapshotWatchNetwork>("ETH");
  const [address, setAddress] = useState("");
  const [label, setLabel] = useState("");
  const [assetFilter, setAssetFilter] = useState<string>("ALL");

  const load = useEffectEvent(async (showSpinner: boolean) => {
    if (showSpinner) setLoading(true);
    setError(null);
    try {
      const [addrRows, runRows, diffResult] = await Promise.all([
        fetchSnapshotAddresses(),
        fetchSnapshotRuns({ data: { limit: 50, status: "done" } }),
        fetchSnapshotDiff({
          data: {
            changesOnly,
            currentRunId: cycleReady ? currentRunId : null,
            previousRunId: cycleReady ? previousRunId : null,
          },
        }),
      ]);
      setAddresses(addrRows);
      setRuns(runRows);
      setDiff(diffResult);
      if (!cycleReady && diffResult.currentRun) {
        setCurrentRunId(diffResult.currentRun.id);
        setPreviousRunId(diffResult.previousRun?.id ?? null);
        setCycleReady(true);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
    } finally {
      if (showSpinner) setLoading(false);
    }
  });

  useEffect(() => {
    void load(true);
  }, [changesOnly, currentRunId, previousRunId, cycleReady]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!canWrite) return;
    const addr = address.trim();
    if (!addr) {
      toast.error("Enter an address");
      return;
    }
    setSaving(true);
    try {
      await createSnapshotAddress({
        data: {
          network,
          address: addr,
          label: label.trim() || null,
        },
      });
      setAddress("");
      setLabel("");
      toast.success("Address added");
      await load(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(row: SnapshotWatchAddress) {
    if (!canWrite) return;
    try {
      await updateSnapshotAddress({ data: { id: row.id, enabled: !row.enabled } });
      await load(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleDelete(id: number) {
    if (!canWrite) return;
    if (!window.confirm("Remove this address from snapshot watch?")) return;
    try {
      await deleteSnapshotAddress({ data: { id } });
      toast.success("Address removed");
      await load(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleRunNow() {
    if (!canWrite) return;
    setRunning(true);
    try {
      const started = await triggerSnapshotRun();
      if (started.run?.id != null) {
        toast.success(
          `Run #${started.run.id}: ${started.run.ok} ok, ${started.run.errors} err / ${started.run.addressCount}`,
        );
        setCurrentRunId(started.run.id);
        setPreviousRunId(null);
        setCycleReady(true);
        await load(false);
        return;
      }

      toast.success("Snapshot started in the background — this usually takes several minutes");
      const beforeId = diff?.currentRun?.id ?? 0;
      const deadline = Date.now() + 15 * 60_000;

      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 5000));
        const [meta, latestRuns] = await Promise.all([
          fetchSnapshotWatchMeta().catch(() => null),
          fetchSnapshotRuns({ data: { limit: 8 } }).catch(() => []),
        ]);
        const newest = latestRuns[0];
        const stillRunning =
          Boolean(meta?.running) || newest?.status === "running";
        const finishedNew =
          newest &&
          newest.id > beforeId &&
          (newest.status === "done" || newest.status === "error");

        if (finishedNew && newest) {
          toast.success(
            `Run #${newest.id}: ${newest.okCount} ok, ${newest.errorCount} err / ${newest.addressCount}`,
          );
          setCurrentRunId(newest.id);
          setPreviousRunId(null);
          setCycleReady(true);
          await load(false);
          return;
        }
        if (stillRunning || (newest && newest.id > beforeId)) {
          continue;
        }
      }
      toast.message("Snapshot still running in background — press Refresh later");
      await load(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  }

  function handleCurrentCycleChange(value: string) {
    const id = Number(value);
    if (!Number.isFinite(id)) return;
    setCycleReady(true);
    setCurrentRunId(id);
    const older = runs.find((r) => r.id < id);
    setPreviousRunId(older?.id ?? null);
  }

  function handlePreviousCycleChange(value: string) {
    setCycleReady(true);
    if (value === "none") {
      setPreviousRunId(null);
      return;
    }
    const id = Number(value);
    if (!Number.isFinite(id)) return;
    setPreviousRunId(id);
  }

  const current = diff?.currentRun;
  const previous = diff?.previousRun;
  const previousOptions = currentRunId
    ? runs.filter((r) => r.id < currentRunId)
    : runs.slice(1);

  const assetOptions = useMemo(() => {
    const set = new Set<string>();
    for (const row of diff?.rows ?? []) {
      const raw = String(row.asset || "").trim().toUpperCase();
      if (!raw) continue;
      if (
        raw === "USDT" ||
        raw === "USDT0" ||
        raw === "USD0" ||
        raw === "BSC-USD" ||
        raw === "USDT.E" ||
        raw === "USDTE"
      ) {
        set.add("USDT");
        continue;
      }
      const usdtTag = raw.match(/^USDT-([A-F0-9]{4,8})$/);
      if (usdtTag && OFFICIAL_USDT_TAGS.has(usdtTag[1].slice(0, 6))) {
        set.add("USDT");
        continue;
      }
      if (raw === "USDC" || raw === "USDC0" || raw === "USDC.E") {
        set.add("USDC");
        continue;
      }
      if (raw === "WETH") {
        set.add("ETH");
        continue;
      }
      // Keep spam labels like USDT-376877 out of the main USDT filter option.
      set.add(raw.includes("-") ? raw : raw.split("-")[0]);
    }
    return preferredFilterAssets([...set]);
  }, [diff?.rows]);

  const filteredRows: SnapshotDiffRow[] = useMemo(() => {
    const rows = diff?.rows ?? [];
    if (assetFilter === "ALL") return rows;
    return rows.filter((row) => assetMatchesFilter(row.asset, assetFilter));
  }, [diff?.rows, assetFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <Switch checked={changesOnly} onCheckedChange={setChangesOnly} />
          Changes only
        </label>
        <Button variant="outline" onClick={() => void load(true)} disabled={loading}>
          Refresh
        </Button>
        {canWrite && (
          <Button onClick={() => void handleRunNow()} disabled={running || loading} loading={running}>
            Run now
          </Button>
        )}
      </div>

      {error && <Alert kind="error">{error}</Alert>}

      {loading && !diff ? (
        <div className="flex justify-center py-16">
          <Spinner className="h-8 w-8" />
        </div>
      ) : (
        <>
          <Card className="space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1 min-w-[240px] flex-1">
                <label className="text-xs text-muted-foreground">Current cycle</label>
                <Select
                  value={currentRunId != null ? String(currentRunId) : undefined}
                  onValueChange={handleCurrentCycleChange}
                  disabled={runs.length === 0}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select current run" />
                  </SelectTrigger>
                  <SelectContent>
                    {runs.map((run, i) => (
                      <SelectItem key={run.id} value={String(run.id)}>
                        {formatRunOption(run, i)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1 min-w-[240px] flex-1">
                <label className="text-xs text-muted-foreground">Previous cycle</label>
                <Select
                  value={
                    previousRunId != null
                      ? String(previousRunId)
                      : previous
                        ? String(previous.id)
                        : undefined
                  }
                  onValueChange={handlePreviousCycleChange}
                  disabled={!currentRunId || previousOptions.length === 0}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select previous run" />
                  </SelectTrigger>
                  <SelectContent>
                    {previousOptions.map((run) => {
                      const idx = runs.findIndex((r) => r.id === run.id);
                      return (
                        <SelectItem key={run.id} value={String(run.id)}>
                          {formatRunOption(run, idx >= 0 ? idx : 1)}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              <span>
                Watch-list: all Transacteller wallets
                {current ? (
                  <>
                    {" · "}
                    Current run #{current.id}
                    {current.finishedAt
                      ? ` · ${new Date(current.finishedAt).toLocaleString()}`
                      : null}
                    {" · "}
                    {current.okCount} ok / {current.errorCount} err
                  </>
                ) : (
                  " · No completed runs yet"
                )}
                {previous ? ` · vs previous #${previous.id}` : null}
              </span>
              <Select value={assetFilter} onValueChange={setAssetFilter}>
                <SelectTrigger className="h-8 w-[140px]">
                  <SelectValue placeholder="Filter" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All assets</SelectItem>
                  {assetOptions.map((a) => (
                    <SelectItem key={a} value={a}>
                      {a}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Asset</th>
                    <th className="py-2 pr-3 font-medium">Network</th>
                    <th className="py-2 pr-3 font-medium">Address</th>
                    <th className="py-2 pr-3 font-medium">Label</th>
                    <th className="py-2 pr-3 font-medium text-right">Previous</th>
                    <th className="py-2 pr-3 font-medium text-right">Current</th>
                    <th className="py-2 pr-3 font-medium text-right">Δ</th>
                    <th className="py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-muted-foreground">
                        {(diff?.rows ?? []).length === 0
                          ? "No snapshot rows yet. Add addresses and wait for the hourly run (or Run now)."
                          : `No rows for ${assetFilter}.`}
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => (
                      <tr
                        key={`${row.network}-${row.address}-${row.asset}`}
                        className="border-b border-border/60"
                      >
                        <td className="py-2 pr-3 font-mono text-xs font-medium">{row.asset}</td>
                        <td className="py-2 pr-3 font-mono text-xs">{row.network}</td>
                        <td className="py-2 pr-3 font-mono text-xs" title={row.address}>
                          {shortAddr(row.address)}
                        </td>
                        <td className="py-2 pr-3">{row.label || "—"}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {formatAmount(row.previousBalance)}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {formatAmount(row.currentBalance)}
                        </td>
                        <td
                          className={`py-2 pr-3 text-right tabular-nums ${directionClass(row.direction)}`}
                        >
                          {formatDelta(row.delta)}
                        </td>
                        <td className={`py-2 ${directionClass(row.direction)}`}>
                          {row.errorMessage || directionLabel(row.direction)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-base font-semibold">Watched addresses</h2>
              <p className="text-sm text-muted-foreground">
                One row per network + address. EVM wallets pull all known token contracts; TRX/SOL/TON
                stay USDT; BTC/BCH/DOGE/… use the native coin. Asset filtering is on the hourly
                report above.
              </p>
            </div>

            {canWrite && (
              <form onSubmit={handleAdd} className="flex flex-wrap items-end gap-3">
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">Network</label>
                  <Select
                    value={network}
                    onValueChange={(v) => setNetwork(v as SnapshotWatchNetwork)}
                  >
                    <SelectTrigger className="w-[120px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SNAPSHOT_WATCH_NETWORKS.map((n) => (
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
                    placeholder="Wallet address"
                    className="font-mono text-sm"
                  />
                </div>
                <div className="space-y-1 w-[160px]">
                  <label className="text-xs text-muted-foreground">Label</label>
                  <Input
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="Optional"
                  />
                </div>
                <Button type="submit" loading={saving}>
                  Add
                </Button>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Network</th>
                    <th className="py-2 pr-3 font-medium">Address</th>
                    <th className="py-2 pr-3 font-medium">Label</th>
                    <th className="py-2 pr-3 font-medium">Enabled</th>
                    {canWrite && <th className="py-2 font-medium">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {addresses.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canWrite ? 5 : 4}
                        className="py-6 text-center text-muted-foreground"
                      >
                        No addresses yet — add them when ready.
                      </td>
                    </tr>
                  ) : (
                    addresses.map((row) => (
                      <tr key={row.id} className="border-b border-border/60">
                        <td className="py-2 pr-3 font-mono text-xs">{row.network}</td>
                        <td className="py-2 pr-3 font-mono text-xs" title={row.address}>
                          {shortAddr(row.address)}
                        </td>
                        <td className="py-2 pr-3">{row.label || "—"}</td>
                        <td className="py-2 pr-3">
                          {canWrite ? (
                            <Switch
                              checked={row.enabled}
                              onCheckedChange={() => void handleToggle(row)}
                            />
                          ) : row.enabled ? (
                            "yes"
                          ) : (
                            "no"
                          )}
                        </td>
                        {canWrite && (
                          <td className="py-2">
                            <Button
                              variant="ghost"
                              className="text-red-600 px-2 py-1"
                              onClick={() => void handleDelete(row.id)}
                            >
                              Delete
                            </Button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
