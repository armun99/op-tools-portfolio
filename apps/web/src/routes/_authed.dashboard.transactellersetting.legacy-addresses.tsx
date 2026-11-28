import { createFileRoute } from "@tanstack/react-router";
import { PermissionGate } from "./_authed";
import { MonitoringAddressesSection } from "@/modules/transacteller/components/MonitoringAddressesSection";
import {
  createLegacyMonitoringAddress,
  deleteLegacyMonitoringAddress,
  fetchLegacyMonitoringAddresses,
  updateLegacyMonitoringAddress,
} from "@/modules/transacteller";

export const Route = createFileRoute("/_authed/dashboard/transactellersetting/legacy-addresses")({
  head: () => ({ meta: [{ title: "Legacy monitoring addresses — Transacteller" }] }),
  component: Page,
});

function Page() {
  return (
    <PermissionGate permission="route_transacteller_setting">
      <div dir="ltr" className="text-left">
        <MonitoringAddressesSection
          api={{
            fetch: fetchLegacyMonitoringAddresses,
            create: createLegacyMonitoringAddress,
            update: updateLegacyMonitoringAddress,
            delete: deleteLegacyMonitoringAddress,
          }}
        />
      </div>
    </PermissionGate>
  );
}
