export type ExchangeId = "mexc" | "kucoin" | "gate" | "bybit" | "coinex" | "lbank";

export interface NetworkInfo {
  network: string;
  depositEnable: boolean;
  withdrawEnable: boolean;
  withdrawFee?: string;
  minDepositAmount?: string;
  minWithdrawAmount?: string;
  maxWithdrawAmount?: string;
  contractAddress?: string;
  networkCode?: string;
  confirmTimes?: string;
  safeConfirmations?: string;
  chain?: string;
}

export interface CurrencyInfoResult {
  success: true;
  currency: string;
  currencyName: string;
  exchange: string;
  totalNetworks: number;
  activeNetworks: number;
  inactiveNetworks: number;
  maintenanceNetworks: number;
  networks: NetworkInfo[];
  fetchedAt: string;
  exchangeId?: ExchangeId;
}

export interface CurrencyInfoError {
  success: false;
  message: string;
  error?: unknown;
}

export type CurrencyInfoResponse = CurrencyInfoResult | CurrencyInfoError;

export interface CompareCurrencySummary {
  currency: string;
  totalExchangesChecked: number;
  successfulExchanges: number;
  failedExchanges: number;
  comparedAt: string;
  availableNetworks?: string[];
  networkCount?: number;
}

export interface CompareCurrencyError {
  exchange: string;
  /** Full human-readable reason (message + API detail when available). */
  error: string;
  message?: string;
  detail?: string;
}
