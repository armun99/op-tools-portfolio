/** Networks supported by custom BalanceGuard monitors */
export const BALANCEGUARD_NETWORKS = [
  "TRX",
  "BNB",
  "ETH",
  "SOL",
  "TON",
  "ARB",
  "MATIC",
  "SONIC",
  "SUI",
  "XRP",
  "OP",
] as const;

export type BalanceGuardNetwork = (typeof BALANCEGUARD_NETWORKS)[number];

export const BALANCEGUARD_ASSET_TYPES = ["native", "token"] as const;
export type BalanceGuardAssetType = (typeof BALANCEGUARD_ASSET_TYPES)[number];

/** Default decimals for native coins per network */
export const NATIVE_DECIMALS: Record<BalanceGuardNetwork, number> = {
  TRX: 6,
  BNB: 18,
  ETH: 18,
  SOL: 9,
  TON: 9,
  ARB: 18,
  MATIC: 18,
  SONIC: 18,
  SUI: 9,
  XRP: 6,
  OP: 18,
};

export interface BalanceMonitorRow {
  id: number;
  label: string;
  network: string;
  /** Masked address */
  address: string;
  assetType: BalanceGuardAssetType;
  contractAddress: string | null;
  symbol: string;
  decimals: number;
  threshold: string;
  pollIntervalMs: number;
  enabled: boolean;
}

export function maskAddress(address: string, visibleStart = 8, visibleEnd = 6): string {
  const trimmed = address.trim();
  if (!trimmed) return trimmed;
  if (trimmed.length <= visibleStart + visibleEnd + 1) {
    return `${trimmed.slice(0, 2)}…${trimmed.slice(-2)}`;
  }
  return `${trimmed.slice(0, visibleStart)}…${trimmed.slice(-visibleEnd)}`;
}

/** Strip MySQL DECIMAL noise for display (e.g. 50000.000000000000000000 → 50,000). */
export function formatMonitorThreshold(value: string): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return value;
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 4,
  }).format(num);
}

export function formatPollInterval(ms: number): string {
  if (ms % 60_000 === 0) return `${ms / 60_000}m`;
  if (ms % 1_000 === 0) return `${ms / 1_000}s`;
  return `${ms}ms`;
}
