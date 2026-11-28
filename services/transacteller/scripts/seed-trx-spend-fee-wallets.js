#!/usr/bin/env node
/**
 * Upsert TRX spending-wallet fee monitors (native TRX + USDT fee collection).
 * Cycles default to ~7 minutes to reduce TronScan rate-limit pressure.
 *
 *   node services/transacteller/scripts/seed-trx-spend-fee-wallets.js
 */
import '../src/bootstrap/loadEnv.js';
import { db } from '../src/config/database.js';
import { encryptAddress, decryptAddress } from '../src/utils/addressCrypto.js';
import { TABLES } from '../src/config/tables.js';
import { SPECIAL_MONITOR_CATEGORIES as C } from '../src/config/specialMonitorCategories.js';

const TABLE = TABLES.specialMonitors;

/** ~7 min TRX / ~7.1–7.4 min USDT (staggered). Override via env if needed. */
const BASE_MS = parseInt(process.env.CHAIN_FEE_SPEND_CYCLE_MS || '420000', 10) || 420000;

/** Spending wallets — network fees (energy+bandwidth) for TRX + USDT txs */
const SPEND_WALLETS = [
    {
        address: 'TCY1hS9V9rH5FyoQvJ4kqTG8b73YmUXQrW',
        label: 'Spend fee 1',
        cycleMs: BASE_MS,
        cycleMs2: BASE_MS + 10000,
    },
    {
        address: 'TQWkZLEa8cRVMNg1V8v637qYBCJx7m54Zu',
        label: 'Spend fee 2',
        cycleMs: BASE_MS + 15000,
        cycleMs2: BASE_MS + 25000,
    },
    {
        address: 'TABm1ygD2W2zxSuTYVshsNHNvr3G6J9CQK',
        label: 'Spend fee 3',
        cycleMs: BASE_MS + 30000,
        cycleMs2: BASE_MS + 40000,
    },
    {
        address: 'TAPGd3ZPwWzfDuVtcwK4Y7irJc25BQRyCZ',
        label: 'Spend fee 4',
        cycleMs: BASE_MS + 45000,
        cycleMs2: BASE_MS + 55000,
    },
];

const queryAsync = (sql, params = []) =>
    new Promise((resolve, reject) => {
        db.query(sql, params, (err, results) => {
            if (err) reject(err);
            else resolve(results);
        });
    });

async function main() {
    await queryAsync(`
        CREATE TABLE IF NOT EXISTS ${TABLE} (
            id INT AUTO_INCREMENT PRIMARY KEY,
            address VARCHAR(512) NOT NULL,
            category VARCHAR(50) NOT NULL,
            network VARCHAR(50) NOT NULL,
            label VARCHAR(255) DEFAULT NULL,
            cycle_ms INT NOT NULL,
            cycle_ms_2 INT DEFAULT NULL,
            enabled TINYINT(1) NOT NULL DEFAULT 1,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_category (category),
            INDEX idx_enabled (enabled)
        )
    `);

    const existing = await queryAsync(
        `SELECT id, address, cycle_ms, cycle_ms_2 FROM ${TABLE} WHERE category = ?`,
        [C.TRX_WITHDRAWAL_FEE],
    );

    /** @type {Map<string, { id: number }>} */
    const have = new Map();
    for (const row of existing) {
        try {
            have.set(decryptAddress(row.address), { id: row.id });
        } catch {
            // skip
        }
    }

    let inserted = 0;
    let updated = 0;
    for (const w of SPEND_WALLETS) {
        const found = have.get(w.address);
        if (found) {
            await queryAsync(
                `UPDATE ${TABLE}
                 SET cycle_ms = ?, cycle_ms_2 = ?, label = COALESCE(label, ?), enabled = 1
                 WHERE id = ?`,
                [w.cycleMs, w.cycleMs2, w.label, found.id],
            );
            updated += 1;
            console.log(
                `[seed] updated ${w.label}: cycle ${w.cycleMs}/${w.cycleMs2}ms (~${Math.round(w.cycleMs / 60000)} min)`,
            );
            continue;
        }
        const encrypted = encryptAddress(w.address, 'TRON');
        await queryAsync(
            `INSERT INTO ${TABLE}
             (address, category, network, label, cycle_ms, cycle_ms_2, enabled)
             VALUES (?, ?, 'TRON', ?, ?, ?, 1)`,
            [encrypted, C.TRX_WITHDRAWAL_FEE, w.label, w.cycleMs, w.cycleMs2],
        );
        inserted += 1;
        console.log(`[seed] inserted ${w.label}: ${w.address}`);
    }

    console.log(`[seed] done — inserted ${inserted}, updated ${updated}`);
    process.exit(0);
}

main().catch((err) => {
    console.error('[seed] Failed:', err.message);
    process.exit(1);
});
