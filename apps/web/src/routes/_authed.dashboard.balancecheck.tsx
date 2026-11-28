import { createFileRoute, Outlet } from "@tanstack/react-router";
import { PermissionGate } from "./_authed";

export const Route = createFileRoute("/_authed/dashboard/balancecheck")({
  component: BalanceGuardLayout,
});

function BalanceGuardLayout() {
  return (
    <PermissionGate permission="route_balance_check">
      <Outlet />
    </PermissionGate>
  );
}
