import { createFileRoute } from "@tanstack/react-router";
import { SnapshotWatchPage } from "@/modules/snapshot-watch/components/SnapshotWatchPage";

export const Route = createFileRoute("/_authed/dashboard/snapshot-watch/hourly")({
  head: () => ({ meta: [{ title: "Snapshot Watch — Hourly" }] }),
  component: SnapshotWatchPage,
});
