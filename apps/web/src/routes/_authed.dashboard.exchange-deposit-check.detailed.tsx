import { createFileRoute } from "@tanstack/react-router";
import { DetailedCheckForm } from "@/modules/exchange-deposit-check/components/DetailedCheckForm";
import { PermissionGate } from "./_authed";

export const Route = createFileRoute("/_authed/dashboard/exchange-deposit-check/detailed")({
  head: () => ({ meta: [{ title: "Detailed currency check on exchange" }] }),
  component: Page,
});

function Page() {
  return (
    <PermissionGate permission="route_exchange_deposit_check">
      <DetailedCheckForm />
    </PermissionGate>
  );
}
