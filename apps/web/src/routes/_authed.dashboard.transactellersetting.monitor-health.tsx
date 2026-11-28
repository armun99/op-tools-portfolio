import { createFileRoute } from "@tanstack/react-router";
import { PermissionGate } from "./_authed";
import { MonitorHealthSection } from "@/modules/transacteller/components/MonitorHealthSection";

export const Route = createFileRoute("/_authed/dashboard/transactellersetting/monitor-health")({
  head: () => ({ meta: [{ title: "Monitor health — Transacteller" }] }),
  component: Page,
});

function Page() {
  return (
    <PermissionGate permission="route_transacteller_setting">
      <div dir="ltr" className="text-left">
        <MonitorHealthSection />
      </div>
    </PermissionGate>
  );
}
