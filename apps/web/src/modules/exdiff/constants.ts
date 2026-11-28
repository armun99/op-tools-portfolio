/** Price sources supported by exdiffWatcher worker */
export const EXDIFF_PRICE_SOURCES = [
  "mexc",
  "kucoin",
  "gateio",
  "bybit",
  "lbank",
  "bingx",
  "disable",
] as const;

export type ExdiffPriceSource = (typeof EXDIFF_PRICE_SOURCES)[number];

export const EXDIFF_PRICE_SOURCE_LABELS: Record<ExdiffPriceSource, string> = {
  mexc: "MEXC",
  kucoin: "KuCoin",
  gateio: "Gate.io",
  bybit: "Bybit",
  lbank: "LBank",
  bingx: "BingX",
  disable: "Disabled",
};

export interface ExdiffSourceRow {
  id: string;
  title: string;
  code: string;
  price_source: string;
  exchange_code: string | null;
  threshold: number | null;
  /** Source vs other exchanges alert threshold (%) */
  sources_threshold: number | null;
}

/** Exchanges in `exchange_excluded_symbols` (worker uses `gate`, not `gateio`) */
export const EXDIFF_EXCLUDED_EXCHANGES = [
  "mexc",
  "kucoin",
  "gate",
  "bybit",
  "lbank",
  "bingx",
] as const;

export type ExdiffExcludedExchange = (typeof EXDIFF_EXCLUDED_EXCHANGES)[number];

export const EXDIFF_EXCLUDED_EXCHANGE_LABELS: Record<ExdiffExcludedExchange, string> = {
  mexc: "MEXC",
  kucoin: "KuCoin",
  gate: "Gate.io",
  bybit: "Bybit",
  lbank: "LBank",
  bingx: "BingX",
};

export interface ExdiffExcludedRow {
  id: number;
  exchange: string;
  symbol: string;
  created_at: string;
}
