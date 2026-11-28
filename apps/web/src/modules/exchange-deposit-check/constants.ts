import type { ExchangeId } from "./types";

export const EXCHANGE_DEPOSIT_EXCHANGES = [
  "mexc",
  "kucoin",
  "gate",
  "bybit",
  "coinex",
  "lbank",
] as const satisfies readonly ExchangeId[];

export const EXCHANGE_DEPOSIT_LABELS: Record<ExchangeId, string> = {
  mexc: "MEXC",
  kucoin: "KuCoin",
  gate: "Gate.io",
  bybit: "Bybit",
  coinex: "CoinEx",
  lbank: "LBank",
};

export const SUPPORTED_EXCHANGES = EXCHANGE_DEPOSIT_EXCHANGES.map((id) => ({
  id,
  name: EXCHANGE_DEPOSIT_LABELS[id],
  status: "active" as const,
  description: `${EXCHANGE_DEPOSIT_LABELS[id]} — full support`,
  features: ["deposit_status", "withdraw_status", "network_info", "fees"],
}));
