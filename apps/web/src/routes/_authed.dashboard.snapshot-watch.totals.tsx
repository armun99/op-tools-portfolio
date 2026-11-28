import { createFileRoute } from "@tanstack/react-router";
import { SnapshotTotalsPage } from "@/modules/snapshot-watch/components/SnapshotTotalsPage";

export const Route = createFileRoute("/_authed/dashboard/snapshot-watch/totals")({
  head: () => ({ meta: [{ title: "Snapshot Watch — Totals" }] }),
  component: SnapshotTotalsPage,
});
