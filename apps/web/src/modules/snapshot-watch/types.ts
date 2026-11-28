export type DiffDirection = "up" | "down" | "flat" | "new" | "missing" | "none";

export interface SnapshotWatchAddress {
  id: number;
  network: string;
  address: string;
  label: string | null;
  asset: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SnapshotWatchRun {
  id: number;
  startedAt: string;
  finishedAt: string | null;
  status: string;
  kind?: string;
  addressCount: number;
  okCount: number;
  errorCount: number;
  note?: string | null;
}

export interface SnapshotHistoryPoint {
  t: string;
  runId: number;
  kind: string;
  balance: number;
  index: number | null;
}

export interface SnapshotHistorySeries {
  addressId: number;
  network: string;
  asset?: string;
  label: string | null;
  points: SnapshotHistoryPoint[];
}

export interface SnapshotHistoryResult {
  success: boolean;
  hours: number;
  series: SnapshotHistorySeries[];
}

export interface SnapshotDiffRow {
  addressId: number;
  network: string;
  address: string;
  label: string | null;
  asset: string;
  previousBalance: number | null;
  currentBalance: number | null;
  delta: number | null;
  direction: DiffDirection;
  currentStatus: string;
  previousStatus: string | null;
  errorMessage: string | null;
}

export interface SnapshotDiffResult {
  success: boolean;
  currentRun: SnapshotWatchRun | null;
  previousRun: SnapshotWatchRun | null;
  rows: SnapshotDiffRow[];
}

export interface SnapshotWatchMeta {
  success: boolean;
  networks: string[];
  watchIdentity?: string;
  schedule: {
    timeZone: string;
    scheduleMinute: number;
    label: string;
  };
  running?: boolean;
}

export interface SnapshotTotalsRow {
  asset: string;
  total: number;
  walletCount: number;
  networks: string[];
  includedSymbols: string[];
}

export interface SnapshotTotalsResult {
  success: boolean;
  run: SnapshotWatchRun | null;
  rows: SnapshotTotalsRow[];
}
