#!/usr/bin/env node
/**
 * Seed categorized special monitors (migrated from index.js hardcoded addresses).
 * Run from repo root or services/transacteller:
 *   node services/transacteller/scripts/seed-special-monitors.js
 */
import '../src/bootstrap/loadEnv.js';
import { db } from '../src/config/database.js';
import { encryptAddress } from '../src/utils/addressCrypto.js';
import { TABLES } from '../src/config/tables.js';
import { SPECIAL_MONITOR_CATEGORIES as C } from '../src/config/specialMonitorCategories.js';

const TABLE = TABLES.specialMonitors;

const CREATE_TABLE_SQL = `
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
    INDEX idx_enabled (enabled),
    INDEX idx_category_enabled (category, enabled)
)`;

/** @type {Array<{ address: string, category: string, network: string, label?: string, cycleMs: number, cycleMs2?: number }>} */
const SEED_ROWS = [
    { address: '0x49137313F8692d427A8F178E2f35F6d34D62bc03', category: C.ETH_COLLECT, network: 'ETH', cycleMs: 190000 },
    { address: '0x73Bb21E5d87ba22661E5f3384D377EC7F7764693', category: C.ETH_COLLECT, network: 'ETH', cycleMs: 200000 },
    { address: '0x287Ca770e9E235225E132d1ba6ea88EE4ecc89f0', category: C.ETH_COLLECT, network: 'ETH', cycleMs: 210000 },

    { address: '0xfFC6Dc6337c7Bd113251c3A34d8a4f030Bf45f5C', category: C.ETH_FEE, network: 'ETH', cycleMs: 184500 },
    { address: '0x5bc7dB693Cdcb06c81Fc4ff279929BD6e48F7cf9', category: C.ETH_FEE, network: 'ETH', cycleMs: 182500 },
    { address: '0x5BACbf0836f222A9F37c6715C66F25EADe15174c', category: C.ETH_FEE, network: 'ETH', cycleMs: 192500 },

    { address: '0x8fEDE5452155C54c4fAA3877C97C7b1Bb75626F7', category: C.ETH_TERMINAL, network: 'ETH', cycleMs: 243000 },
    { address: '0x9883e2C324cE83f0207a9c5a0Af25612f5402704', category: C.ETH_TERMINAL, network: 'ETH', cycleMs: 258000 },
    { address: '0xa9Db8D84b920983cc6407f0Ca03763900Af08Fa5', category: C.ETH_TERMINAL, network: 'ETH', cycleMs: 274000 },

    { address: 'TSJoJ2cPqhNBdtkUHvpEPhnsQBmQorHrJ7', category: C.TRX_FEE_MONITOR, network: 'TRON', cycleMs: 180500 },
    { address: 'TMU6euu3pdyJc78og5BjaZNMUa2LM1MmSE', category: C.TRX_FEE_MONITOR, network: 'TRON', cycleMs: 189500 },
    { address: 'TUYW7gpzXRJCXzK6mC8EZazvCLW1vY7wHt', category: C.TRX_FEE_MONITOR, network: 'TRON', cycleMs: 196500 },
    { address: 'TAZV4zQBEcyHqjwdv6H4bAync2rkkKRMEi', category: C.TRX_FEE_MONITOR, network: 'TRON', cycleMs: 205000 },

    { address: 'TC9zwm3dFcxSLYu5vJQXASpz1yWJUJ3VJY', category: C.TRX_WITHDRAWAL_FEE, network: 'TRON', cycleMs: 181000, cycleMs2: 185000 },
    { address: 'TA2avJpmrZttLC32SADz4xLuG4TZmfJSHi', category: C.TRX_WITHDRAWAL_FEE, network: 'TRON', cycleMs: 191000, cycleMs2: 196000 },
    { address: 'TDQEtvUf9X5SPwbptJwVX52B2qD5YSCPUN', category: C.TRX_WITHDRAWAL_FEE, network: 'TRON', cycleMs: 200000, cycleMs2: 206000 },
    { address: 'TLCum5EYREphGN41VBuknkxw4wTHBxpGKB', category: C.TRX_WITHDRAWAL_FEE, network: 'TRON', cycleMs: 210000, cycleMs2: 216000 },

    { address: 'r37zRfdC1iJJoE4Sd8iLiJPpsMjzcPQvVF', category: C.XRP, network: 'XRP', label: 'H', cycleMs: 50000 },
    { address: 'rw7JZSKCuSC1aAe74NtQesd1iEA5zEYnZq', category: C.XRP, network: 'XRP', label: 'L S2', cycleMs: 60000 },
    { address: 'rLH8gRrW6iu3gQ3bjeiLR2tpBJH5U7Wory', category: C.XRP, network: 'XRP', label: 'L OLD', cycleMs: 70000 },
    { address: 'rL63izGSb8Xr3R86RXVeyXg5hQy4x4UTxo', category: C.XRP, network: 'XRP', label: 'H OLD', cycleMs: 80000 },
];

function queryAsync(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.query(sql, params, (err, results) => {
            if (err) reject(err);
            else resolve(results);
        });
    });
}

async function main() {
    await queryAsync(CREATE_TABLE_SQL);

    const [{ count }] = await queryAsync(`SELECT COUNT(*) AS count FROM ${TABLE}`);
    if (Number(count) > 0) {
        console.log(`[seed] ${TABLE} already has ${count} row(s) — skipping (truncate table to re-seed)`);
        process.exit(0);
    }

    for (const row of SEED_ROWS) {
        const encrypted = encryptAddress(row.address, row.network);
        await queryAsync(
            `INSERT INTO ${TABLE}
             (address, category, network, label, cycle_ms, cycle_ms_2, enabled)
             VALUES (?, ?, ?, ?, ?, ?, 1)`,
            [
                encrypted,
                row.category,
                row.network,
                row.label ?? null,
                row.cycleMs,
                row.cycleMs2 ?? null,
            ],
        );
    }

    console.log(`[seed] Inserted ${SEED_ROWS.length} rows into ${TABLE}`);
    process.exit(0);
}

main().catch((err) => {
    console.error('[seed] Failed:', err.message);
    process.exit(1);
});
