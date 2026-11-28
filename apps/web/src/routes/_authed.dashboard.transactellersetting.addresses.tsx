import { createFileRoute } from "@tanstack/react-router";
import { PermissionGate } from "./_authed";
import { MonitoringAddressesSection } from "@/modules/transacteller/components/MonitoringAddressesSection";
import {
  createMonitoringAddress,
  deleteMonitoringAddress,
  fetchMonitoringAddresses,
  updateMonitoringAddress,
} from "@/modules/transacteller";

export const Route = createFileRoute("/_authed/dashboard/transactellersetting/addresses")({
  head: () => ({ meta: [{ title: "Transacteller addresses" }] }),
  component: Page,
});

function Page() {
  return (
    <PermissionGate permission="route_transacteller_setting">
      <div dir="ltr" className="text-left">
        <MonitoringAddressesSection
          api={{
            fetch: fetchMonitoringAddresses,
            create: createMonitoringAddress,
            update: updateMonitoringAddress,
            delete: deleteMonitoringAddress,
          }}
        />
      </div>
    </PermissionGate>
  );
}
