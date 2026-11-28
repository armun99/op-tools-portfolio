import type { RowDataPacket } from "mysql2";
import { getSourcesTableName, query } from "./db.server";

interface SourceRow extends RowDataPacket {
  id: string;
  title: string;
  code: string;
  price_source: string;
  exchange_code: string | null;
  threshold: number | null;
  sources_threshold: number | null;
}

export async function ensureExdiffSchema() {
  const table = getSourcesTableName();
  await query(`
    CREATE TABLE IF NOT EXISTS \`${table}\` (
      id VARCHAR(255) PRIMARY KEY,
      title VARCHAR(255),
      code VARCHAR(255),
      price_source VARCHAR(255),
      exchange_code VARCHAR(255),
      threshold DECIMAL(5,2) DEFAULT NULL,
      sources_threshold DECIMAL(5,2) DEFAULT NULL
    )
  `);

  for (const column of [
    "threshold DECIMAL(5,2) DEFAULT NULL",
    "sources_threshold DECIMAL(5,2) DEFAULT NULL",
  ]) {
    try {
      await query(`ALTER TABLE \`${table}\` ADD COLUMN ${column}`);
    } catch {
      // column already exists
    }
  }

  try {
    await query(`ALTER TABLE \`${table}\` DROP COLUMN source_threshold`);
  } catch {
    // legacy typo column — already removed
  }
}

function mapRow(row: SourceRow) {
  return {
    id: row.id,
    title: row.title,
    code: row.code,
    price_source: row.price_source,
    exchange_code: row.exchange_code,
    threshold: row.threshold !== null ? Number(row.threshold) : null,
    sources_threshold:
      row.sources_threshold !== null ? Number(row.sources_threshold) : null,
  };
}

export async function listSources(search?: string) {
  await ensureExdiffSchema();
  const table = getSourcesTableName();
  const rows = await query<SourceRow[]>(
    `SELECT * FROM \`${table}\` ORDER BY code ASC`,
  );
  let items = rows.map(mapRow);
  const q = search?.trim().toLowerCase();
  if (q) {
    items = items.filter(
      (r) =>
        r.code.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        r.price_source.toLowerCase().includes(q),
    );
  }
  return items;
}

export async function getSourceByCode(code: string) {
  await ensureExdiffSchema();
  const table = getSourcesTableName();
  const rows = await query<SourceRow[]>(
    `SELECT * FROM \`${table}\` WHERE code = ? LIMIT 1`,
    [code.trim().toUpperCase()],
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function addSource(input: {
  id: string;
  title: string;
  code: string;
  price_source: string;
  exchange_code?: string | null;
  threshold?: number | null;
  sources_threshold?: number | null;
}) {
  await ensureExdiffSchema();
  const table = getSourcesTableName();
  const code = input.code.trim().toUpperCase();

  const existing = await getSourceByCode(code);
  if (existing) {
    throw new Error(`Symbol ${code} is already registered.`);
  }

  await query(
    `INSERT INTO \`${table}\` (id, title, code, price_source, exchange_code, threshold, sources_threshold)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id.trim(),
      input.title.trim(),
      code,
      input.price_source.trim().toLowerCase(),
      input.exchange_code?.trim() || null,
      input.threshold ?? null,
      input.sources_threshold ?? null,
    ],
  );

  const created = await getSourceByCode(code);
  if (!created) throw new Error("Failed to create source.");
  return created;
}

export async function updateSourceByCode(
  code: string,
  input: {
    id: string;
    title: string;
    price_source: string;
    exchange_code?: string | null;
    threshold?: number | null;
    sources_threshold?: number | null;
  },
) {
  await ensureExdiffSchema();
  const table = getSourcesTableName();
  const normalizedCode = code.trim().toUpperCase();

  const existing = await getSourceByCode(normalizedCode);
  if (!existing) throw new Error("Source not found.");

  await query(
    `UPDATE \`${table}\`
     SET id = ?, title = ?, price_source = ?, exchange_code = ?, threshold = ?, sources_threshold = ?
     WHERE code = ?`,
    [
      input.id.trim(),
      input.title.trim(),
      input.price_source.trim().toLowerCase(),
      input.exchange_code?.trim() || null,
      input.threshold ?? null,
      input.sources_threshold ?? null,
      normalizedCode,
    ],
  );

  const updated = await getSourceByCode(normalizedCode);
  if (!updated) throw new Error("Failed to update source.");
  return updated;
}

export async function deleteSourceByCode(code: string) {
  await ensureExdiffSchema();
  const table = getSourcesTableName();
  const normalizedCode = code.trim().toUpperCase();

  const existing = await getSourceByCode(normalizedCode);
  if (!existing) throw new Error("Source not found.");

  await query(`DELETE FROM \`${table}\` WHERE code = ?`, [normalizedCode]);
  return { ok: true };
}
