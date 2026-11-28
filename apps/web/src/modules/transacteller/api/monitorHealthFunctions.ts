import { createServerFn } from "@tanstack/react-start";

export const fetchMonitorHealth = createServerFn({ method: "POST" }).handler(async () => {
  const { requireRoutePermission } = await import("@/modules/auth/server/guard.server");
  await requireRoutePermission("route_transacteller_setting");
  const { listMonitorHealthRows, listUncoveredMonitoringAddresses } = await import(
    "../server/monitorHealth.server"
  );

  const [rows, uncovered] = await Promise.all([
    listMonitorHealthRows(),
    listUncoveredMonitoringAddresses(),
  ]);

  return { rows, uncovered };
});
