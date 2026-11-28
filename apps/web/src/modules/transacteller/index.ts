/**
 * Transacteller module — dashboard UI + server functions.
 *
 * Phase 1 (now): server functions talk to MySQL directly (same DB as the worker).
 * Phase 2: replace server/*.server.ts calls with HTTP client → services/transacteller API.
 */
export { MONITORING_NETWORKS, MONITOR_HEALTH_NETWORKS, maskAddress, normalizeNetwork } from "./constants";
export type { MonitoringAddressRow, MonitoringNetwork } from "./constants";

export {
  fetchMonitoringAddresses,
  createMonitoringAddress,
  deleteMonitoringAddress,
  updateMonitoringAddress,
} from "./api/functions";

export {
  fetchLegacyMonitoringAddresses,
  createLegacyMonitoringAddress,
  deleteLegacyMonitoringAddress,
  updateLegacyMonitoringAddress,
} from "./api/legacyAddressFunctions";

export {
  SPECIAL_MONITOR_CATEGORIES,
  SPECIAL_MONITOR_CATEGORY_LABELS,
  CATEGORY_NETWORK,
  categoryRequiresLabel,
  categoryRequiresCycle2,
} from "./special-monitor-constants";
export type { SpecialMonitorCategory, SpecialMonitorRow } from "./special-monitor-constants";

export {
  fetchSpecialMonitors,
  createSpecialMonitor,
  deleteSpecialMonitor,
  updateSpecialMonitorAddress,
} from "./api/specialMonitorFunctions";

export {
  fetchTransferLimits,
  createTransferLimit,
  updateTransferLimit,
  deleteTransferLimit,
} from "./api/limitsFunctions";

export {
  fetchAddressBookEntries,
  createAddressBookEntry,
  updateAddressBookLabel,
  updateAddressBookAddress,
  deleteAddressBookEntry,
} from "./api/addressBookFunctions";

export {
  fetchInputWatchAddresses,
  createInputWatchAddress,
  updateInputWatchAddress,
  deleteInputWatchAddress,
  fetchInputTransfers,
} from "./api/inputTxFunctions";

export type { TransferLimitRow, AddressBookRow, InputWatchAddressRow, InputTransferRow } from "./constants";
export { INPUT_TX_NETWORKS } from "./constants";

export { fetchMonitorHealth } from "./api/monitorHealthFunctions";
export type { MonitorHealthRow, MonitorHealthStatus } from "./monitor-health-constants";
