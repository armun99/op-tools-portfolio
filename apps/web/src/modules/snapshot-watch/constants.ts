/** Transacteller monitoring networks (watch identity = network + address). */
export const SNAPSHOT_WATCH_NETWORKS = [
  "ETH",
  "BSC",
  "BNB",
  "POL",
  "ARB",
  "OP",
  "SOL",
  "TON",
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
  "DOT",
  "SUI",
  "FIL",
  "KCC",
  "SONIC",
] as const;

export type SnapshotWatchNetwork = (typeof SNAPSHOT_WATCH_NETWORKS)[number];

/** @deprecated Watch-list no longer filters by asset; kept for chart/history labels. */
export const PHASE1_ASSET = "USDT";

/** @deprecated Prefer assets discovered in hourly diffs / totals. */
export const SNAPSHOT_ASSETS = ["USDT"] as const;

export type SnapshotAsset = (typeof SNAPSHOT_ASSETS)[number];
