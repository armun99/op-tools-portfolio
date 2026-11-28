import { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button, Card, Spinner } from "@/components/ui";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { fetchSnapshotHistory } from "../api/functions";
import type { SnapshotHistorySeries } from "../types";

const HOUR_OPTIONS = [6, 12, 24, 48, 72] as const;
const PALETTE = [
  "#2563eb",
  "#16a34a",
  "#ca8a04",
  "#dc2626",
  "#9333ea",
  "#0891b2",
  "#ea580c",
  "#4f46e5",
  "#059669",
  "#be123c",
];

function seriesKey(s: SnapshotHistorySeries) {
  return `${s.addressId}:${s.asset || "USDT"}`;
}

function seriesLabel(s: SnapshotHistorySeries) {
  const asset = s.asset || "USDT";
  return s.label
    ? `${s.network} · ${asset} · ${s.label}`
    : `${s.network} · ${asset} #${s.addressId}`;
}

function formatTick(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function buildIndexChartData(series: SnapshotHistorySeries[]) {
  /** Map time → row */
  const byTime = new Map<string, Record<string, number | string | null>>();
  for (const s of series) {
    const key = seriesKey(s);
    for (const p of s.points) {
      if (p.index == null || !Number.isFinite(p.index)) continue;
      const t = typeof p.t === "string" ? p.t : new Date(p.t).toISOString();
      if (!byTime.has(t)) byTime.set(t, { t });
      byTime.get(t)![key] = Math.round(p.index * 100) / 100;
    }
  }
  return [...byTime.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, row]) => row);
}

function buildAbsoluteChartData(series: SnapshotHistorySeries | null) {
  if (!series) return [];
  return series.points
    .filter((p) => Number.isFinite(p.balance))
    .map((p) => ({
      t: typeof p.t === "string" ? p.t : new Date(p.t).toISOString(),
      balance: p.balance,
    }));
}

export function SnapshotBalanceChart() {
  const [hours, setHours] = useState<(typeof HOUR_OPTIONS)[number]>(24);
  const [series, setSeries] = useState<SnapshotHistorySeries[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string>("");
  const [mounted, setMounted] = useState(false);

  async function load(h = hours) {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSnapshotHistory({ data: { hours: h } });
      setSeries(data.series ?? []);
      if (!selectedId && data.series?.[0]) {
        setSelectedId(seriesKey(data.series[0]));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    void load(hours);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload when hours changes
  }, [hours]);

  const indexData = useMemo(() => buildIndexChartData(series), [series]);
  const selected = series.find((s) => seriesKey(s) === selectedId) ?? null;
  const absoluteData = useMemo(() => buildAbsoluteChartData(selected), [selected]);

  // Cap overview lines for readability
  const overviewSeries = series.slice(0, 12);

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">10‑min balance chart</h2>
          <p className="text-sm text-muted-foreground">
            Index view (window start = 100) for comparing token balances. Pick one series for the
            absolute amount.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={String(hours)}
            onValueChange={(v) => setHours(Number(v) as (typeof HOUR_OPTIONS)[number])}
          >
            <SelectTrigger className="w-[120px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {HOUR_OPTIONS.map((h) => (
                <SelectItem key={h} value={String(h)}>
                  Last {h}h
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={() => void load()} disabled={loading}>
            Refresh chart
          </Button>
        </div>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {!mounted || (loading && series.length === 0) ? (
        <div className="flex justify-center py-12">
          <Spinner className="h-8 w-8" />
        </div>
      ) : series.length === 0 ? (
        <p className="text-sm text-muted-foreground py-8 text-center">
          No chart points yet. Short samples run every 10 minutes (plus hourly report runs).
        </p>
      ) : (
        <>
          <div>
            <h3 className="text-sm font-medium mb-2">
              Relative change (index){series.length > 12 ? " — first 12 addresses" : ""}
            </h3>
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={indexData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                  <XAxis
                    dataKey="t"
                    tickFormatter={formatTick}
                    minTickGap={40}
                    className="text-xs"
                  />
                  <YAxis
                    domain={["auto", "auto"]}
                    tickFormatter={(v) => `${v}`}
                    className="text-xs"
                    width={48}
                    label={{ value: "index", angle: -90, position: "insideLeft" }}
                  />
                  <Tooltip
                    labelFormatter={(l) => formatTick(String(l))}
                    formatter={(value: number, name: string) => {
                      const s = overviewSeries.find((x) => seriesKey(x) === name);
                      return [`${value}`, s ? seriesLabel(s) : name];
                    }}
                  />
                  <Legend
                    formatter={(value) => {
                      const s = overviewSeries.find((x) => seriesKey(x) === value);
                      return s ? seriesLabel(s) : value;
                    }}
                  />
                  {overviewSeries.map((s, i) => (
                    <Line
                      key={seriesKey(s)}
                      type="monotone"
                      dataKey={seriesKey(s)}
                      stroke={PALETTE[i % PALETTE.length]}
                      dot={false}
                      strokeWidth={1.75}
                      connectNulls
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1 min-w-[220px] flex-1">
                <label className="text-xs text-muted-foreground">Detail series (absolute)</label>
                <Select value={selectedId} onValueChange={setSelectedId}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Pick an address" />
                  </SelectTrigger>
                  <SelectContent>
                    {series.map((s) => (
                      <SelectItem key={seriesKey(s)} value={seriesKey(s)}>
                        {seriesLabel(s)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="h-[240px] w-full">
              {absoluteData.length === 0 ? (
                <p className="text-sm text-muted-foreground py-8 text-center">
                  No absolute points for this address in the window.
                </p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={absoluteData}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                    <XAxis dataKey="t" tickFormatter={formatTick} minTickGap={40} className="text-xs" />
                    <YAxis
                      domain={["auto", "auto"]}
                      tickFormatter={(v) =>
                        Number(v).toLocaleString("en-US", { maximumFractionDigits: 0 })
                      }
                      className="text-xs"
                      width={72}
                    />
                    <Tooltip
                      labelFormatter={(l) => formatTick(String(l))}
                      formatter={(value: number) => [
                        Number(value).toLocaleString("en-US", { maximumFractionDigits: 6 }),
                        selected?.asset || "token",
                      ]}
                    />
                    <Line
                      type="monotone"
                      dataKey="balance"
                      stroke="#2563eb"
                      dot={false}
                      strokeWidth={2}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </>
      )}
    </Card>
  );
}
