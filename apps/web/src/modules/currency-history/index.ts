export const TOOL_TABS = [
  {
    icon: "📖",
    label: "Chronicle",
    to: "/dashboard/currency-history",
  },
] as const;

export { ASSET_STATUSES, ASSET_STATUS_LABELS } from "./constants";
export type {
  AssetStatus,
  ChronicleAsset,
  ChronicleEvent,
  CreateAssetInput,
  CreateEventInput,
  UpdateAssetInput,
} from "./types";
