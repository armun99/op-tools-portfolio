import { db } from '../../config/database.js';
import { decryptAddress, encryptAddress } from '../../utils/addressCrypto.js';
import { TABLES } from '../../config/tables.js';

const TABLE = TABLES.specialMonitors;

const queryAsync = (sql, params = []) =>
    new Promise((resolve, reject) => {
        db.query(sql, params, (err, results) => {
            if (err) reject(err);
            else resolve(results);
        });
    });

function decryptRow(row) {
    try {
        return {
            id: row.id,
            address: decryptAddress(row.address),
            category: row.category,
            network: row.network,
            label: row.label,
            cycleMs: row.cycle_ms,
            cycleMs2: row.cycle_ms_2,
            enabled: Boolean(row.enabled),
        };
    } catch (err) {
        console.warn(`[special-monitors] Skipping undecryptable row id=${row.id}: ${err.message}`);
        return null;
    }
}

export async function getEnabledSpecialMonitors(category = null) {
    const sql = category
        ? `SELECT id, address, category, network, label, cycle_ms, cycle_ms_2, enabled
           FROM ${TABLE} WHERE enabled = 1 AND category = ? ORDER BY id`
        : `SELECT id, address, category, network, label, cycle_ms, cycle_ms_2, enabled
           FROM ${TABLE} WHERE enabled = 1 ORDER BY category, id`;

    const params = category ? [category] : [];
    const rows = await queryAsync(sql, params);
    return rows.map(decryptRow).filter(Boolean);
}

export async function addSpecialMonitor({
    address,
    category,
    network,
    label = null,
    cycleMs,
    cycleMs2 = null,
    enabled = true,
}) {
    const encrypted = encryptAddress(address.trim(), network);
    await queryAsync(
        `INSERT INTO ${TABLE}
         (address, category, network, label, cycle_ms, cycle_ms_2, enabled)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [encrypted, category, network, label, cycleMs, cycleMs2, enabled ? 1 : 0],
    );
}
