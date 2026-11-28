import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Alert, Button, Card, Input, PageHeader, Spinner } from "@/components/ui";
import { WritePermissionGate } from "@/routes/_authed";
import { useAuth } from "@/lib/auth";
import { ASSET_STATUS_LABELS } from "../constants";
import type { ChronicleAsset } from "../types";
import { createChronicleAsset, getChronicleAsset, listChronicleAssets } from "../api/functions";
import { EventTimeline } from "./EventTimeline";

function getErrorMessage(e: unknown, fallback: string) {
  return e instanceof Error ? e.message : fallback;
}

export function AssetListPage() {
  const { hasWritePermission } = useAuth();
  const canWrite = hasWritePermission("route_currency_history");
  const [q, setQ] = useState("");
  const [assets, setAssets] = useState<ChronicleAsset[]>([]);
  const [searchEvents, setSearchEvents] = useState<ChronicleAsset | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [symbol, setSymbol] = useState("");
  const [name, setName] = useState("");

  async function load(search = q) {
    setLoading(true);
    setError(null);
    setSearchEvents(null);
    try {
      const trimmed = search.trim();
      const data = await listChronicleAssets({
        data: { q: trimmed || undefined },
      });
      setAssets(data.assets);

      if (trimmed && data.assets.length === 1) {
        const detail = await getChronicleAsset({ data: { id: data.assets[0].id } });
        setSearchEvents(detail.asset);
      } else if (trimmed && /^\d+$/.test(trimmed)) {
        const id = Number(trimmed);
        const match = data.assets.find((a) => a.id === id);
        if (match) {
          const detail = await getChronicleAsset({ data: { id: match.id } });
          setSearchEvents(detail.asset);
        }
      }
    } catch (e) {
      const message = getErrorMessage(e, "Failed to load currencies");
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initial load only
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const result = await createChronicleAsset({
        data: {
          symbol: symbol.trim(),
          name: name.trim(),
        },
      });
      toast.success(`${result.asset.symbol} added (ID ${result.asset.id})`);
      setSymbol("");
      setName("");
      setShowForm(false);
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to create currency"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div dir="ltr" className="text-left">
      <PageHeader
        title="Currency Chronicle"
        subtitle="Log what happened for each currency over time"
        action={
          <WritePermissionGate permission="route_currency_history">
            <Button type="button" onClick={() => setShowForm((v) => !v)}>
              {showForm ? "Cancel" : "Add currency"}
            </Button>
          </WritePermissionGate>
        }
      />

      {error && (
        <div className="mb-4">
          <Alert kind="error">{error}</Alert>
        </div>
      )}

      {showForm && canWrite && (
        <Card className="mb-6">
          <form onSubmit={handleCreate} className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <label className="text-sm font-medium">Symbol</label>
              <Input
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                placeholder="e.g. BTC"
                required
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Name</label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Bitcoin"
                required
              />
            </div>
            <div className="md:col-span-2">
              <Button type="submit" loading={saving}>
                Create currency
              </Button>
            </div>
          </form>
        </Card>
      )}

      <Card className="mb-6">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void load();
          }}
        >
          <div className="min-w-[240px] flex-1 space-y-2">
            <label className="text-sm font-medium">Search events</label>
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Currency ID, symbol, or name"
            />
          </div>
          <Button type="submit" variant="outline" loading={loading}>
            Search
          </Button>
        </form>
      </Card>

      {searchEvents && (
        <Card className="mb-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">
                {searchEvents.symbol} — {searchEvents.name}
              </h2>
              <p className="text-sm text-muted-foreground">
                Currency ID: {searchEvents.id} · {searchEvents.events?.length ?? 0} events
              </p>
            </div>
            <Link
              to="/dashboard/currency-history/$assetId"
              params={{ assetId: String(searchEvents.id) }}
              className="text-sm text-primary hover:underline"
            >
              Open currency →
            </Link>
          </div>
          <EventTimeline events={searchEvents.events ?? []} />
        </Card>
      )}

      {loading && assets.length === 0 ? (
        <div className="flex justify-center py-16">
          <Spinner className="h-8 w-8 text-primary" />
        </div>
      ) : assets.length === 0 ? (
        <Card className="text-center text-muted-foreground">
          No currencies found.
        </Card>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-white/10 bg-muted/40 text-left">
                <th className="px-4 py-3 font-semibold">ID</th>
                <th className="px-4 py-3 font-semibold">Symbol</th>
                <th className="px-4 py-3 font-semibold">Name</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Events</th>
                <th className="px-4 py-3 font-semibold">Last event</th>
              </tr>
            </thead>
            <tbody>
              {assets.map((asset) => (
                <tr key={asset.id} className="border-b border-white/5 hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-mono text-muted-foreground">{asset.id}</td>
                  <td className="px-4 py-3">
                    <Link
                      to="/dashboard/currency-history/$assetId"
                      params={{ assetId: String(asset.id) }}
                      className="font-semibold text-primary hover:underline"
                    >
                      {asset.symbol}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{asset.name}</td>
                  <td className="px-4 py-3">{ASSET_STATUS_LABELS[asset.status]}</td>
                  <td className="px-4 py-3">{asset.eventCount ?? 0}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {asset.lastEvent ? (
                      <>
                        <div className="text-foreground">{asset.lastEvent.event}</div>
                        <div className="text-xs">
                          {new Date(asset.lastEvent.startedAt).toLocaleDateString()}
                        </div>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
