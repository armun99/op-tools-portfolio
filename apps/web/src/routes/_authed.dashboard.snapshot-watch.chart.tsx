import { createFileRoute } from "@tanstack/react-router";
import { SnapshotBalanceChart } from "@/modules/snapshot-watch/components/SnapshotBalanceChart";

export const Route = createFileRoute("/_authed/dashboard/snapshot-watch/chart")({
  head: () => ({ meta: [{ title: "Snapshot Watch — Chart" }] }),
  component: ChartPage,
});

function ChartPage() {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Balance samples every 10 minutes. Separate from the hourly report used for cycle diffs.
      </p>
      <SnapshotBalanceChart />
    </div>
  );
}
