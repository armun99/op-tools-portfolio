import { getBybitCurrencyInfo } from './services/bybit.js';
import { getCoinexCurrencyInfo } from './services/coinex.js';
import { getGateCurrencyInfo } from './services/gateio.js';
import { getKucoinCurrencyInfo } from './services/kucoin.js';
import { getLbankCurrencyInfo } from './services/lbank.js';
import { getMexcCurrencyInfo } from './services/mexc.js';
import { EXCHANGE_DEPOSIT_EXCHANGES } from './constants.js';

export async function getCurrencyInfoForExchange(exchange, currency) {
  switch (exchange) {
    case 'mexc':
      return getMexcCurrencyInfo(currency);
    case 'kucoin':
      return getKucoinCurrencyInfo(currency);
    case 'gate':
      return getGateCurrencyInfo(currency);
    case 'bybit':
      return getBybitCurrencyInfo(currency);
    case 'coinex':
      return getCoinexCurrencyInfo(currency);
    case 'lbank':
      return getLbankCurrencyInfo(currency);
    default:
      return { success: false, message: 'صرافی پشتیبانی نمی‌شود' };
  }
}

/** Flatten API / thrown error bodies into a short readable string. */
function formatErrorDetail(value) {
  if (value == null || value === '') return undefined;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed ? trimmed.slice(0, 2000) : undefined;
  }
  if (value instanceof Error) return value.message.slice(0, 2000);
  try {
    return JSON.stringify(value).slice(0, 2000);
  } catch {
    return String(value).slice(0, 500);
  }
}

/**
 * Build a stable error object for API + logs.
 * `error` is the full human-readable reason (message + detail when both exist).
 */
function buildExchangeFailure(exchange, result) {
  const message =
    (result && typeof result.message === 'string' && result.message.trim()) ||
    'خطا در دریافت اطلاعات';
  const detail = formatErrorDetail(result?.error);
  const reason =
    detail && detail !== message ? `${message} | ${detail}` : message;

  console.warn(`[exchange-deposit-check] ${exchange} failed: ${reason}`);

  return {
    exchange,
    error: reason,
    message,
    ...(detail ? { detail } : {}),
  };
}

function buildThrownFailure(exchange, error) {
  const message = error instanceof Error ? error.message : 'خطای نامشخص';
  console.warn(`[exchange-deposit-check] ${exchange} threw: ${message}`);
  return {
    exchange,
    error: message,
    message,
  };
}

export async function compareCurrencyAcrossExchanges(currency, exchanges = [...EXCHANGE_DEPOSIT_EXCHANGES]) {
  const results = [];
  const errors = [];

  for (const exchange of exchanges) {
    try {
      const result = await getCurrencyInfoForExchange(exchange, currency);
      if (result.success) {
        results.push({ ...result, exchange });
      } else {
        errors.push(buildExchangeFailure(exchange, result));
      }
    } catch (error) {
      errors.push(buildThrownFailure(exchange, error));
    }
  }

  const summary = {
    currency: currency.toUpperCase(),
    totalExchangesChecked: exchanges.length,
    successfulExchanges: results.length,
    failedExchanges: errors.length,
    comparedAt: new Date().toISOString(),
  };

  if (results.length > 0) {
    const allNetworks = new Set();
    for (const result of results) {
      if (result.success) {
        for (const network of result.networks) {
          allNetworks.add(network.network);
        }
      }
    }
    summary.availableNetworks = Array.from(allNetworks);
    summary.networkCount = allNetworks.size;
  }

  if (errors.length > 0) {
    console.warn(
      `[exchange-deposit-check] compare ${currency.toUpperCase()}: ` +
        `${errors.length}/${exchanges.length} exchange(s) failed — ` +
        errors.map((e) => `${e.exchange}: ${e.error}`).join('; '),
    );
  }

  return {
    success: true,
    summary,
    results,
    errors: errors.length > 0 ? errors : undefined,
  };
}
