import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ToolTabsLayout } from "@/components/layout/ToolTabsLayout";
import { TOOL_TABS } from "@/modules/snapshot-watch";
import { PermissionGate } from "./_authed";

export const Route = createFileRoute("/_authed/dashboard/snapshot-watch")({
  head: () => ({ meta: [{ title: "Snapshot Watch" }] }),
  component: SnapshotWatchLayout,
});

function SnapshotWatchLayout() {
  return (
    <PermissionGate permission="route_snapshot_watch">
      <ToolTabsLayout
        title="Snapshot Watch"
        subtitle="Hourly diffs, currency totals across wallets, and optional 10‑min chart."
        tabs={TOOL_TABS}
      >
        <Outlet />
      </ToolTabsLayout>
    </PermissionGate>
  );
}
