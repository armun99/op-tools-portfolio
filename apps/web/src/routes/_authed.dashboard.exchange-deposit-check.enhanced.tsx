import { createFileRoute } from "@tanstack/react-router";
import { CompareCheckForm } from "@/modules/exchange-deposit-check/components/CompareCheckForm";
import { PermissionGate } from "./_authed";

export const Route = createFileRoute("/_authed/dashboard/exchange-deposit-check/enhanced")({
  head: () => ({ meta: [{ title: "Compare currency status across exchanges" }] }),
  component: Page,
});

function Page() {
  return (
    <PermissionGate permission="route_exchange_deposit_check">
      <CompareCheckForm />
    </PermissionGate>
  );
}
