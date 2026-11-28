export function countNetworkStats(networks) {
  let activeNetworks = 0;
  let inactiveNetworks = 0;
  let maintenanceNetworks = 0;

  for (const network of networks) {
    if (network.depositEnable && network.withdrawEnable) {
      activeNetworks++;
    } else if (!network.depositEnable && !network.withdrawEnable) {
      inactiveNetworks++;
    } else {
      maintenanceNetworks++;
    }
  }

  return {
    totalNetworks: networks.length,
    activeNetworks,
    inactiveNetworks,
    maintenanceNetworks,
  };
}
