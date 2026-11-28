import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ToolTabsLayout } from "@/components/layout/ToolTabsLayout";
import { TOOL_TABS } from "@/modules/exchange-deposit-check";
import { PermissionGate } from "./_authed";

export const Route = createFileRoute("/_authed/dashboard/exchange-deposit-check")({
  component: ExchangeDepositLayout,
});

function ExchangeDepositLayout() {
  return (
    <PermissionGate permission="route_exchange_deposit_check">
      <ToolTabsLayout
        title="Deposit And Withdrawal Check"
        subtitle="Check deposit and withdrawal status on exchanges"
        tabs={TOOL_TABS}
      >
        <Outlet />
      </ToolTabsLayout>
    </PermissionGate>
  );
}
