/** Snapshot Watch tabs — hourly report is the default home. */
export const APP_ID = "snapshot-watch" as const;

export const TOOL_TABS = [
  {
    icon: "📸",
    label: "Hourly report",
    to: "/dashboard/snapshot-watch/hourly",
  },
  {
    icon: "Σ",
    label: "Totals",
    to: "/dashboard/snapshot-watch/totals",
  },
  {
    icon: "📈",
    label: "10‑min chart",
    to: "/dashboard/snapshot-watch/chart",
  },
] as const;

export { SNAPSHOT_WATCH_NETWORKS, SNAPSHOT_ASSETS, PHASE1_ASSET } from "./constants";
export type { SnapshotAsset, SnapshotWatchNetwork } from "./constants";
export type {
  SnapshotWatchAddress,
  SnapshotDiffRow,
  SnapshotDiffResult,
  DiffDirection,
} from "./types";
