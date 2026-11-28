import './src/bootstrap/loadEnv.js';

import express from 'express';
import { ASSET_STATUSES, EVENT_SEVERITIES, EVENT_TYPES } from './src/constants.js';
import { ensureTables } from './src/db.js';
import {
  createAsset,
  createEvent,
  deleteEvent,
  getAssetById,
  listAssets,
  updateAsset,
} from './src/assets.js';

const PORT = Number(process.env.CURRENCY_HISTORY_PORT || 3104);
const API_KEY = process.env.CURRENCY_HISTORY_API_KEY?.trim();

if (!API_KEY) {
  console.error('[@op-tools/currency-history] CURRENCY_HISTORY_API_KEY is required');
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

function sendError(res, err) {
  const status = err?.status || 500;
  const message = err instanceof Error ? err.message : String(err);
  if (status >= 500) {
    console.error('[@op-tools/currency-history]', message);
  }
  return res.status(status).json({ success: false, error: message });
}

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'currency-history',
    eventTypes: EVENT_TYPES,
    severities: EVENT_SEVERITIES,
    statuses: ASSET_STATUSES,
  });
});

app.get('/api/meta', requireApiKey, (_req, res) => {
  res.json({
    success: true,
    eventTypes: EVENT_TYPES,
    severities: EVENT_SEVERITIES,
    statuses: ASSET_STATUSES,
  });
});

app.get('/api/assets', requireApiKey, async (req, res) => {
  try {
    const data = await listAssets({
      q: req.query.q ? String(req.query.q) : '',
      status: req.query.status ? String(req.query.status) : undefined,
    });
    return res.json(data);
  } catch (err) {
    return sendError(res, err);
  }
});

app.post('/api/assets', requireApiKey, async (req, res) => {
  try {
    const data = await createAsset(req.body ?? {});
    return res.status(201).json(data);
  } catch (err) {
    return sendError(res, err);
  }
});

app.get('/api/assets/:id', requireApiKey, async (req, res) => {
  try {
    const data = await getAssetById(req.params.id);
    return res.json(data);
  } catch (err) {
    return sendError(res, err);
  }
});

app.patch('/api/assets/:id', requireApiKey, async (req, res) => {
  try {
    const data = await updateAsset(req.params.id, req.body ?? {});
    return res.json(data);
  } catch (err) {
    return sendError(res, err);
  }
});

app.post('/api/assets/:id/events', requireApiKey, async (req, res) => {
  try {
    const data = await createEvent(req.params.id, req.body ?? {});
    return res.status(201).json(data);
  } catch (err) {
    return sendError(res, err);
  }
});

app.delete('/api/events/:id', requireApiKey, async (req, res) => {
  try {
    const data = await deleteEvent(req.params.id);
    return res.json(data);
  } catch (err) {
    return sendError(res, err);
  }
});

async function main() {
  try {
    await ensureTables();
    console.log('[@op-tools/currency-history] MySQL tables ready');
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[@op-tools/currency-history] DB init failed:', message);
    process.exit(1);
  }

  app.listen(PORT, () => {
    console.log(`[@op-tools/currency-history] listening on http://127.0.0.1:${PORT}`);
  });
}

main();
