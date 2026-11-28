import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Alert, BackLink, Button, Card, Input, PageHeader, Spinner } from "@/components/ui";
import { WritePermissionGate } from "@/routes/_authed";
import { useAuth } from "@/lib/auth";
import type { ChronicleAsset } from "../types";
import {
  createChronicleEvent,
  deleteChronicleEvent,
  getChronicleAsset,
} from "../api/functions";
import { EventTimeline } from "./EventTimeline";

function getErrorMessage(e: unknown, fallback: string) {
  return e instanceof Error ? e.message : fallback;
}

function toDateInputValue(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export function AssetDetailPage({ assetId }: { assetId: number }) {
  const { hasWritePermission } = useAuth();
  const canWrite = hasWritePermission("route_currency_history");
  const [asset, setAsset] = useState<ChronicleAsset | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showEventForm, setShowEventForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [eventText, setEventText] = useState("");
  const [eventDate, setEventDate] = useState(() => toDateInputValue(new Date().toISOString()));

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const data = await getChronicleAsset({ data: { id: assetId } });
      setAsset(data.asset);
    } catch (e) {
      const message = getErrorMessage(e, "Failed to load currency");
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assetId]);

  async function handleCreateEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!asset) return;
    setSaving(true);
    try {
      const data = await createChronicleEvent({
        data: {
          assetId: asset.id,
          event: eventText.trim(),
          startedAt: new Date(eventDate).toISOString(),
        },
      });
      setAsset(data.asset);
      setEventText("");
      setEventDate(toDateInputValue(new Date().toISOString()));
      setShowEventForm(false);
      toast.success("Event added");
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to add event"));
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteEvent(eventId: number) {
    if (!confirm("Delete this event?")) return;
    setDeletingId(eventId);
    try {
      const data = await deleteChronicleEvent({ data: { eventId } });
      setAsset(data.asset);
      toast.success("Event deleted");
    } catch (e) {
      toast.error(getErrorMessage(e, "Failed to delete event"));
    } finally {
      setDeletingId(null);
    }
  }

  if (loading && !asset) {
    return (
      <div className="flex justify-center py-16">
        <Spinner className="h-8 w-8 text-primary" />
      </div>
    );
  }

  if (error && !asset) {
    return (
      <div dir="ltr" className="text-left">
        <BackLink to="/dashboard/currency-history" label="Back to chronicle" />
        <Alert kind="error">{error}</Alert>
      </div>
    );
  }

  if (!asset) return null;

  return (
    <div dir="ltr" className="text-left">
      <BackLink to="/dashboard/currency-history" label="Back to chronicle" />
      <PageHeader
        title={`${asset.symbol} — ${asset.name}`}
        subtitle={`Currency ID: ${asset.id}`}
        action={
          <WritePermissionGate permission="route_currency_history">
            <Button type="button" onClick={() => setShowEventForm((v) => !v)}>
              {showEventForm ? "Cancel" : "Add event"}
            </Button>
          </WritePermissionGate>
        }
      />

      {showEventForm && canWrite && (
        <Card className="mb-6">
          <h2 className="mb-4 text-lg font-semibold">New event</h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Currency ID {asset.id} · {asset.symbol} · {asset.name}
          </p>
          <form onSubmit={handleCreateEvent} className="grid gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Date</label>
              <Input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Event</label>
              <textarea
                className="min-h-[120px] w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                value={eventText}
                onChange={(e) => setEventText(e.target.value)}
                placeholder="What happened? e.g. 2-day maintenance, rebrand, hack news, delisted"
                required
              />
            </div>
            <Button type="submit" loading={saving}>
              Save event
            </Button>
          </form>
        </Card>
      )}

      <Card>
        <h2 className="mb-6 text-lg font-semibold">All events</h2>
        <EventTimeline
          events={asset.events ?? []}
          canWrite={canWrite}
          onDelete={handleDeleteEvent}
          deletingId={deletingId}
        />
      </Card>
    </div>
  );
}
