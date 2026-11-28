import type { ChronicleEvent } from "../types";

function formatDate(iso: string | null | undefined) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function EventTimeline({
  events,
  canWrite,
  onDelete,
  deletingId,
}: {
  events: ChronicleEvent[];
  canWrite?: boolean;
  onDelete?: (eventId: number) => void;
  deletingId?: number | null;
}) {
  if (events.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        No events yet. Add the first entry for this currency.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-white/10">
      <table className="w-full min-w-[720px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-white/10 bg-muted/40 text-left">
            <th className="px-4 py-3 font-semibold">Currency ID</th>
            <th className="px-4 py-3 font-semibold">Symbol</th>
            <th className="px-4 py-3 font-semibold">Name</th>
            <th className="px-4 py-3 font-semibold">Date</th>
            <th className="px-4 py-3 font-semibold">Event</th>
            {canWrite && <th className="px-4 py-3 font-semibold" />}
          </tr>
        </thead>
        <tbody>
          {events.map((row) => (
            <tr key={row.id} className="border-b border-white/5 hover:bg-white/[0.02]">
              <td className="px-4 py-3 font-mono text-muted-foreground">{row.currencyId}</td>
              <td className="px-4 py-3 font-semibold">{row.symbol ?? "—"}</td>
              <td className="px-4 py-3">{row.name ?? "—"}</td>
              <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                {formatDate(row.startedAt)}
              </td>
              <td className="px-4 py-3 whitespace-pre-wrap">{row.event}</td>
              {canWrite && onDelete && (
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    className="text-xs text-destructive hover:underline disabled:opacity-50"
                    disabled={deletingId === row.id}
                    onClick={() => onDelete(row.id)}
                  >
                    {deletingId === row.id ? "Deleting…" : "Delete"}
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
