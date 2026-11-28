/** Hot-wallet inbound watchlist (phase 1 EVM). */
export const INPUT_TX_NETWORKS = [
  "ETH",
  "BSC",
  "ARB",
  "POL",
  "OP",
  "BASE",
  "AVAX",
] as const;

export type InputTxNetwork = (typeof INPUT_TX_NETWORKS)[number];

export interface InputWatchAddressRow {
  id: number;
  label: string;
  address: string;
  network: string;
  enabled: boolean;
}

export interface InputTransferRow {
  id: number;
  hash: string;
  from: string;
  to: string;
  amount: string;
  tokenSymbol: string;
  network: string;
  watchedLabel: string;
  sentToTelegram: boolean;
  createdAt: string;
}

/** Suggested networks for the dropdown — users can also type any custom network. */
export const MONITORING_NETWORKS = [
  "ETH",
  "BSC",
  "BNB",
  "POL",
  "ARB",
  "OP",
  "SOL",
  "TON",
  "DOT",
  "SUI",
  "FIL",
  "XRP",
  "FTM",
  "TRX",
  "BTC",
  "LTC",
  "DOGE",
  "BCH",
  "DASH",
  "ADA",
  "AVAX",
  "BASE",
] as const;

/** Networks shown on Monitor Health (FTM wallets appear as SONIC). */
export const MONITOR_HEALTH_NETWORKS = MONITORING_NETWORKS.map((n) =>
  n === "FTM" ? "SONIC" : n,
);

/** @deprecated Prefer `string` — networks are free-form; this remains for suggestion typing. */
export type MonitoringNetwork = string;

/** Normalize user-entered network codes (trim + uppercase). */
export function normalizeNetwork(network: string): string {
  return network.trim().toUpperCase();
}

/** Public list row — address is always masked, never full plaintext */
export interface MonitoringAddressRow {
  id: number;
  label: string;
  address: string;
  network: string;
}

export interface TransferLimitRow {
  symbol: string;
  limitValue: string;
}

export interface AddressBookRow {
  /** Encrypted address from DB — opaque key for update/delete */
  rowKey: string;
  address: string;
  label: string;
}

/** Mask wallet address for UI (e.g. 0x1FMyZn…YuKzZ, bc1qk9d…9jc86) */
export function maskAddress(address: string, visibleStart = 8, visibleEnd = 6): string {
  const trimmed = address.trim();
  if (!trimmed) return trimmed;
  if (trimmed.length <= visibleStart + visibleEnd + 1) {
    return `${trimmed.slice(0, 2)}…${trimmed.slice(-2)}`;
  }
  return `${trimmed.slice(0, visibleStart)}…${trimmed.slice(-visibleEnd)}`;
}
