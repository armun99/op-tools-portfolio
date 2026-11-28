export const TOOL_TABS = [
  {
    icon: "⚖️",
    label: "Compare exchanges",
    to: "/dashboard/exchange-deposit-check/enhanced",
  },
  {
    icon: "🔎",
    label: "Single check",
    to: "/dashboard/exchange-deposit-check/detailed",
  },
] as const;

/** @deprecated Use TOOL_TABS */
export const HUB_ITEMS = TOOL_TABS;

export {
  EXCHANGE_DEPOSIT_EXCHANGES,
  EXCHANGE_DEPOSIT_LABELS,
  SUPPORTED_EXCHANGES,
} from "./constants";
export type { CurrencyInfoResult, ExchangeId, NetworkInfo } from "./types";
