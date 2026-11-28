export const CHECKER_LABELS: Record<string, string> = {
  decrypt: "Decrypt error",
  dot: "DOT transfers",
  sui: "SUI transfers",
  fil: "FIL transfers",
  "eth-coin": "ETH native",
  "eth-hw": "ETH tokens (HW)",
  "trx-hw": "TRX + USDT",
  btt: "BTT token",
  ton: "TON",
  "bsc-token": "BNB tokens",
  "bnb-coin": "BNB native",
  arb: "ARB tokens",
  "arb-eth-coin": "ARB ETH native",
  sonic: "Sonic",
  "pol-coin": "POL native",
  "pol-token": "POL tokens",
  "op-eth-coin": "OP ETH native",
  "op-token": "OP tokens",
  sol: "SOL",
  base: "BASE",
  "avax-coin": "AVAX native",
  "avax-token": "AVAX tokens",
  btc: "BTC",
  ltc: "LTC",
  doge: "DOGE",
  bch: "BCH",
  dash: "DASH",
  ada: "ADA / Cardano",
  xrp: "XRP",
};

/** FTM rebranded to Sonic — addresses stay network=FTM in DB; health UI shows Sonic. */
export function displayMonitorNetwork(network: string): string {
  const n = String(network || "").trim().toUpperCase();
  if (n === "FTM" || n === "S" || n === "SONIC") return "SONIC";
  return network;
}

export type MonitorHealthStatus = "ok" | "warning" | "error" | "unknown";

export type MonitorHealthRow = {
  addressId: number;
  network: string;
  checker: string;
  checkerLabel: string;
  addressLabel: string;
  maskedAddress: string;
  status: MonitorHealthStatus;
  consecutiveFailures: number;
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
  lastErrorMessage: string | null;
};
