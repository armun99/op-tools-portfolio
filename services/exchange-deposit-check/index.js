import './src/bootstrap/loadEnv.js';

import express from 'express';
import {
  EXCHANGE_DEPOSIT_EXCHANGES,
  SUPPORTED_EXCHANGES,
} from './src/constants.js';
import {
  compareCurrencyAcrossExchanges,
  getCurrencyInfoForExchange,
} from './src/currency.js';

const PORT = Number(process.env.EXCHANGE_DEPOSIT_CHECK_PORT || 3102);
const API_KEY = process.env.EXCHANGE_DEPOSIT_CHECK_API_KEY?.trim();

if (!API_KEY) {
  console.error('[@op-tools/exchange-deposit-check] EXCHANGE_DEPOSIT_CHECK_API_KEY is required');
  process.exit(1);
}

const app = express();
app.use(express.json({ limit: '1mb' }));

function requireApiKey(req, res, next) {
  const key = req.get('X-API-Key');
  if (!key || key !== API_KEY) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'exchange-deposit-check' });
});

app.get('/api/exchanges', requireApiKey, (_req, res) => {
  res.json({
    success: true,
    exchanges: SUPPORTED_EXCHANGES,
    totalCount: SUPPORTED_EXCHANGES.length,
    activeCount: SUPPORTED_EXCHANGES.length,
  });
});

app.post('/api/currency/check', requireApiKey, async (req, res) => {
  const { exchange, currency } = req.body ?? {};
  if (!exchange || !EXCHANGE_DEPOSIT_EXCHANGES.includes(exchange)) {
    return res.status(400).json({ success: false, message: 'صرافی نامعتبر است' });
  }
  if (!currency || typeof currency !== 'string' || !currency.trim()) {
    return res.status(400).json({ success: false, message: 'نام ارز الزامی است' });
  }

  const result = await getCurrencyInfoForExchange(exchange, currency.trim());
  if (!result.success) {
    const detail =
      result.error != null
        ? typeof result.error === 'string'
          ? result.error
          : JSON.stringify(result.error)
        : '';
    console.warn(
      `[exchange-deposit-check] check ${exchange}/${currency.trim().toUpperCase()} failed: ` +
        `${result.message || 'unknown'}${detail ? ` | ${detail}` : ''}`,
    );
  }
  return res.json(result);
});

app.post('/api/currency/compare', requireApiKey, async (req, res) => {
  const { currency, exchanges } = req.body ?? {};
  if (!currency || typeof currency !== 'string' || !currency.trim()) {
    return res.status(400).json({ success: false, message: 'نام ارز الزامی است' });
  }

  const list =
    Array.isArray(exchanges) && exchanges.length > 0
      ? exchanges.filter((e) => EXCHANGE_DEPOSIT_EXCHANGES.includes(e))
      : [...EXCHANGE_DEPOSIT_EXCHANGES];

  const result = await compareCurrencyAcrossExchanges(currency.trim(), list);
  return res.json(result);
});

app.listen(PORT, () => {
  console.log(`[@op-tools/exchange-deposit-check] listening on http://127.0.0.1:${PORT}`);
});
