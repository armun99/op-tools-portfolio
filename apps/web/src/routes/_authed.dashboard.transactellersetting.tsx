import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ToolTabsLayout } from "@/components/layout/ToolTabsLayout";
import { TOOL_TABS } from "@/modules/transacteller/manifest";
import { PermissionGate } from "./_authed";

export const Route = createFileRoute("/_authed/dashboard/transactellersetting")({
  component: TransactellerLayout,
});

function TransactellerLayout() {
  return (
    <PermissionGate permission="route_transacteller_setting">
      <ToolTabsLayout
        title="Transacteller Settings"
        subtitle="Blockchain transaction monitoring"
        tabs={TOOL_TABS}
      >
        <Outlet />
      </ToolTabsLayout>
    </PermissionGate>
  );
}
