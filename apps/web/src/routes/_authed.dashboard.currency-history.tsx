import { createFileRoute, Outlet } from "@tanstack/react-router";
import { PermissionGate } from "./_authed";

export const Route = createFileRoute("/_authed/dashboard/currency-history")({
  component: CurrencyHistoryLayout,
});

function CurrencyHistoryLayout() {
  return (
    <PermissionGate permission="route_currency_history">
      <Outlet />
    </PermissionGate>
  );
}
