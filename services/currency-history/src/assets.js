import { ASSET_STATUSES, EVENT_SEVERITIES, EVENT_TYPES } from './constants.js';
import { ensureTables, getPool } from './db.js';

function normalizeSymbol(symbol) {
  return String(symbol || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

function toIso(value) {
  if (value == null) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function mapAssetRow(row) {
  return {
    id: Number(row.id),
    symbol: row.symbol,
    name: row.name,
    status: row.status,
    notes: row.notes ?? null,
    listedAt: toIso(row.listed_at),
    delistedAt: toIso(row.delisted_at),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapEventRow(row) {
  return {
    id: Number(row.id),
    currencyId: Number(row.asset_id),
    symbol: row.symbol ?? null,
    name: row.name ?? null,
    event: row.title ?? '',
    startedAt: toIso(row.started_at),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

async function getEventsForAsset(assetId) {
  const [rows] = await getPool().query(
    `SELECT e.*, a.symbol, a.name
     FROM currency_history_events e
     INNER JOIN currency_history_assets a ON a.id = e.asset_id
     WHERE e.asset_id = ?
     ORDER BY e.started_at DESC, e.id DESC`,
    [assetId],
  );
  return rows.map(mapEventRow);
}

export async function listAssets({ q = '', status } = {}) {
  await ensureTables();
  const params = [];
  const where = [];

  if (status && ASSET_STATUSES.includes(status)) {
    where.push('a.status = ?');
    params.push(status);
  }

  const query = String(q || '').trim();
  if (query) {
    const idQuery = /^\d+$/.test(query) ? Number(query) : null;
    if (idQuery != null) {
      where.push('(a.id = ? OR a.symbol LIKE ? OR a.name LIKE ?)');
      const like = `%${query}%`;
      params.push(idQuery, like, like);
    } else {
      const like = `%${query}%`;
      where.push('(a.symbol LIKE ? OR a.name LIKE ?)');
      params.push(like, like);
    }
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const [rows] = await getPool().query(
    `
    SELECT
      a.*,
      (
        SELECT e.title FROM currency_history_events e
        WHERE e.asset_id = a.id
        ORDER BY e.started_at DESC, e.id DESC
        LIMIT 1
      ) AS last_event_title,
      (
        SELECT e.started_at FROM currency_history_events e
        WHERE e.asset_id = a.id
        ORDER BY e.started_at DESC, e.id DESC
        LIMIT 1
      ) AS last_event_at,
      (SELECT COUNT(*) FROM currency_history_events e WHERE e.asset_id = a.id) AS event_count
    FROM currency_history_assets a
    ${whereSql}
    ORDER BY a.symbol ASC
    `,
    params,
  );

  const assets = rows.map((row) => ({
    ...mapAssetRow(row),
    eventCount: Number(row.event_count || 0),
    lastEvent: row.last_event_title
      ? {
          event: row.last_event_title,
          startedAt: toIso(row.last_event_at),
        }
      : null,
  }));

  return { success: true, assets, total: assets.length };
}

export async function getAssetById(id) {
  await ensureTables();
  const assetId = Number(id);
  if (!Number.isFinite(assetId) || assetId <= 0) {
    const err = new Error('Invalid currency id');
    err.status = 400;
    throw err;
  }

  const [rows] = await getPool().query(
    `SELECT * FROM currency_history_assets WHERE id = ? LIMIT 1`,
    [assetId],
  );
  if (!rows.length) {
    const err = new Error('Currency not found');
    err.status = 404;
    throw err;
  }

  const events = await getEventsForAsset(assetId);

  return {
    success: true,
    asset: {
      ...mapAssetRow(rows[0]),
      events,
    },
  };
}

export async function createAsset(input) {
  await ensureTables();
  const symbol = normalizeSymbol(input.symbol);
  const name = String(input.name || '').trim();
  const status = input.status && ASSET_STATUSES.includes(input.status) ? input.status : 'active';
  const notes = input.notes != null ? String(input.notes).trim() || null : null;
  const listedAt = input.listedAt ? new Date(input.listedAt) : null;
  const delistedAt = input.delistedAt ? new Date(input.delistedAt) : null;

  if (!symbol) {
    const err = new Error('Symbol is required');
    err.status = 400;
    throw err;
  }
  if (!name) {
    const err = new Error('Name is required');
    err.status = 400;
    throw err;
  }

  try {
    const [result] = await getPool().query(
      `INSERT INTO currency_history_assets
        (symbol, name, status, notes, listed_at, delisted_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        symbol,
        name,
        status,
        notes,
        listedAt && !Number.isNaN(listedAt.getTime()) ? listedAt : null,
        delistedAt && !Number.isNaN(delistedAt.getTime()) ? delistedAt : null,
      ],
    );
    return getAssetById(Number(result.insertId));
  } catch (e) {
    if (e && e.code === 'ER_DUP_ENTRY') {
      const err = new Error('Symbol already exists');
      err.status = 409;
      throw err;
    }
    throw e;
  }
}

export async function updateAsset(id, input) {
  await ensureTables();
  const assetId = Number(id);
  const existing = await getAssetById(assetId);
  const current = existing.asset;

  const symbol =
    input.symbol != null ? normalizeSymbol(input.symbol) : current.symbol;
  const name = input.name != null ? String(input.name).trim() : current.name;
  const status =
    input.status != null && ASSET_STATUSES.includes(input.status)
      ? input.status
      : current.status;
  const notes =
    input.notes !== undefined
      ? input.notes == null
        ? null
        : String(input.notes).trim() || null
      : current.notes;
  const listedAt =
    input.listedAt !== undefined
      ? input.listedAt
        ? new Date(input.listedAt)
        : null
      : current.listedAt
        ? new Date(current.listedAt)
        : null;
  const delistedAt =
    input.delistedAt !== undefined
      ? input.delistedAt
        ? new Date(input.delistedAt)
        : null
      : current.delistedAt
        ? new Date(current.delistedAt)
        : null;

  if (!symbol || !name) {
    const err = new Error('Symbol and name are required');
    err.status = 400;
    throw err;
  }

  try {
    await getPool().query(
      `UPDATE currency_history_assets
       SET symbol = ?, name = ?, status = ?, notes = ?, listed_at = ?, delisted_at = ?
       WHERE id = ?`,
      [
        symbol,
        name,
        status,
        notes,
        listedAt && !Number.isNaN(listedAt.getTime()) ? listedAt : null,
        delistedAt && !Number.isNaN(delistedAt.getTime()) ? delistedAt : null,
        assetId,
      ],
    );
  } catch (e) {
    if (e && e.code === 'ER_DUP_ENTRY') {
      const err = new Error('Symbol already exists');
      err.status = 409;
      throw err;
    }
    throw e;
  }

  return getAssetById(assetId);
}

export async function createEvent(assetId, input) {
  await ensureTables();
  const assetResult = await getAssetById(assetId);
  const asset = assetResult.asset;

  const eventText = String(input.event ?? input.title ?? '').trim();
  const startedAt = input.startedAt ? new Date(input.startedAt) : null;
  const createdBy =
    input.createdBy != null ? String(input.createdBy).trim() || null : null;

  if (!eventText) {
    const err = new Error('Event description is required');
    err.status = 400;
    throw err;
  }
  if (!startedAt || Number.isNaN(startedAt.getTime())) {
    const err = new Error('Date is required');
    err.status = 400;
    throw err;
  }

  const [result] = await getPool().query(
    `INSERT INTO currency_history_events
      (asset_id, type, severity, title, body, started_at, created_by)
     VALUES (?, 'note', 'info', ?, NULL, ?, ?)`,
    [Number(assetId), eventText, startedAt, createdBy],
  );

  const detail = await getAssetById(assetId);
  const event = detail.asset.events.find((e) => e.id === Number(result.insertId));
  return { success: true, event, asset: detail.asset };
}

export async function deleteEvent(eventId) {
  await ensureTables();
  const id = Number(eventId);
  const [rows] = await getPool().query(
    `SELECT asset_id FROM currency_history_events WHERE id = ? LIMIT 1`,
    [id],
  );
  if (!rows.length) {
    const err = new Error('Event not found');
    err.status = 404;
    throw err;
  }
  const assetId = Number(rows[0].asset_id);
  await getPool().query(`DELETE FROM currency_history_events WHERE id = ?`, [id]);
  const detail = await getAssetById(assetId);
  return { success: true, asset: detail.asset };
}
