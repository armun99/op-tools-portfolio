import { createFileRoute } from "@tanstack/react-router";
import { PermissionGate } from "./_authed";
import { InputTxSection } from "@/modules/transacteller/components/InputTxSection";

export const Route = createFileRoute("/_authed/dashboard/transactellersetting/input-txs")({
  head: () => ({ meta: [{ title: "Monitoring input txs" }] }),
  component: Page,
});

function Page() {
  return (
    <PermissionGate permission="route_transacteller_setting">
      <InputTxSection />
    </PermissionGate>
  );
}
