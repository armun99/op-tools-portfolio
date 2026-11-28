import { loadMonorepoEnv } from "@/modules/transacteller/server/env.server";
import type {
  CompareCurrencySummary,
  CurrencyInfoResponse,
  ExchangeId,
} from "../types";
import { EXCHANGE_DEPOSIT_EXCHANGES } from "../constants";

function getServiceConfig() {
  loadMonorepoEnv();
  const baseUrl =
    process.env.EXCHANGE_DEPOSIT_CHECK_URL?.trim() || "http://127.0.0.1:3102";
  const apiKey = process.env.EXCHANGE_DEPOSIT_CHECK_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "EXCHANGE_DEPOSIT_CHECK_API_KEY is not set in .env. Start the exchange-deposit-check service (npm run start:exchange-deposit-check).",
    );
  }
  return { baseUrl, apiKey };
}

async function serviceFetch(path: string, init?: RequestInit) {
  const { baseUrl, apiKey } = getServiceConfig();
  try {
    return await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
        "X-API-Key": apiKey,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/ECONNREFUSED|fetch failed|ENOTFOUND/i.test(message)) {
      throw new Error(
        `exchange-deposit-check service is unavailable (${baseUrl}). Start it with npm run start:exchange-deposit-check.`,
      );
    }
    throw error;
  }
}

async function parseServiceJson<T>(response: Response): Promise<T> {
  try {
    return (await response.json()) as T;
  } catch {
    throw new Error(`Invalid response from exchange-deposit-check service (HTTP ${response.status})`);
  }
}

export async function fetchSupportedExchangesFromService() {
  const response = await serviceFetch("/api/exchanges");
  const data = await parseServiceJson<{ error?: string } & Record<string, unknown>>(response);
  if (!response.ok) {
    throw new Error(data.error || "Failed to fetch exchanges");
  }
  return data as {
    success: true;
    exchanges: typeof import("../constants").SUPPORTED_EXCHANGES;
    totalCount: number;
    activeCount: number;
  };
}

export async function checkCurrencyOnService(
  exchange: ExchangeId,
  currency: string,
): Promise<CurrencyInfoResponse> {
  const response = await serviceFetch("/api/currency/check", {
    method: "POST",
    body: JSON.stringify({ exchange, currency }),
  });
  const data = await parseServiceJson<CurrencyInfoResponse & { error?: string }>(response);
  if (!response.ok && !("success" in data)) {
    throw new Error(data.error || `Service error (HTTP ${response.status})`);
  }
  return data;
}

export async function compareCurrencyOnService(
  currency: string,
  exchanges: ExchangeId[] = [...EXCHANGE_DEPOSIT_EXCHANGES],
) {
  const response = await serviceFetch("/api/currency/compare", {
    method: "POST",
    body: JSON.stringify({ currency, exchanges }),
  });
  const data = await parseServiceJson<
    | {
        success: true;
        summary: CompareCurrencySummary;
        results: Array<CurrencyInfoResponse & { exchange: ExchangeId }>;
        errors?: Array<{ exchange: string; error: string; message?: string; detail?: string }>;
      }
    | { success?: false; message?: string; error?: string }
  >(response);

  if (!response.ok && data.success !== true) {
    throw new Error(
      ("message" in data && data.message) ||
        data.error ||
        `Service error (HTTP ${response.status})`,
    );
  }

  return data as {
    success: true;
    summary: CompareCurrencySummary;
    results: Array<CurrencyInfoResponse & { exchange: ExchangeId }>;
    errors?: Array<{ exchange: string; error: string; message?: string; detail?: string }>;
  };
}
