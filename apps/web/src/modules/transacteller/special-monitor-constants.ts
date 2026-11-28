export const SPECIAL_MONITOR_CATEGORIES = [
  "eth_collect",
  "eth_fee",
  "eth_terminal",
  "trx_fee_monitor",
  "trx_withdrawal_fee",
  "xrp",
] as const;

export type SpecialMonitorCategory = (typeof SPECIAL_MONITOR_CATEGORIES)[number];

export const SPECIAL_MONITOR_CATEGORY_LABELS: Record<SpecialMonitorCategory, string> = {
  eth_collect: "ETH collect",
  eth_fee: "ETH fee",
  eth_terminal: "ETH terminal",
  trx_fee_monitor: "TRX fee monitor",
  trx_withdrawal_fee: "CLCT TRX",
  xrp: "XRP",
};

export const CATEGORY_NETWORK: Record<SpecialMonitorCategory, string> = {
  eth_collect: "ETH",
  eth_fee: "ETH",
  eth_terminal: "ETH",
  trx_fee_monitor: "TRON",
  trx_withdrawal_fee: "TRON",
  xrp: "XRP",
};

export function categoryRequiresLabel(category: SpecialMonitorCategory) {
  return category === "xrp";
}

export function categoryRequiresCycle2(category: SpecialMonitorCategory) {
  return category === "trx_withdrawal_fee";
}

export interface SpecialMonitorRow {
  id: number;
  address: string;
  category: SpecialMonitorCategory;
  network: string;
  label: string | null;
  cycleMs: number;
  cycleMs2: number | null;
  enabled: boolean;
}
