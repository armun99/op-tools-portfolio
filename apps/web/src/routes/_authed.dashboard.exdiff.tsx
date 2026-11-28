import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ToolTabsLayout } from "@/components/layout/ToolTabsLayout";
import { TOOL_TABS } from "@/modules/exdiff/manifest";
import { PermissionGate } from "./_authed";

export const Route = createFileRoute("/_authed/dashboard/exdiff")({
  component: ExdiffLayout,
});

function ExdiffLayout() {
  return (
    <PermissionGate permission="route_exdiff_watcher">
      <ToolTabsLayout
        title="ExDiff Watcher Setting"
        subtitle="Exchange price difference monitor"
        tabs={TOOL_TABS}
      >
        <Outlet />
      </ToolTabsLayout>
    </PermissionGate>
  );
}
