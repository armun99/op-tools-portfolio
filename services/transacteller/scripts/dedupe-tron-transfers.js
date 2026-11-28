/**
 * Dedupe Tron transfer rows and ensure unique indexes.
 * TRX: UNIQUE(hash, contract_type) so FeeContract + TransferContract can coexist.
 * Tokens: UNIQUE(hash).
 * Run: node scripts/dedupe-tron-transfers.js
 */
import '../src/bootstrap/loadEnv.js';
import mysql from 'mysql2/promise';
import {
    TRON_TRX_TRANSFERS_TABLE,
    TRON_TOKEN_TRANSFERS_TABLE,
} from '../src/config/tables.js';

async function tableStats(conn, table) {
    const [rows] = await conn.query(`
        SELECT COUNT(*) AS total, COUNT(DISTINCT hash) AS distinct_hashes
        FROM ${table}
    `);
    return rows[0];
}

async function dedupeTrxByHashAndType(conn, table) {
    const [result] = await conn.query(`
        DELETE FROM ${table}
        WHERE id NOT IN (
            SELECT id FROM (
                SELECT MIN(id) AS id
                FROM ${table}
                GROUP BY hash, COALESCE(contract_type, '')
            ) AS keep_rows
        )
    `);
    return result.affectedRows ?? 0;
}

async function dedupeByHash(conn, table) {
    const [result] = await conn.query(`
        DELETE FROM ${table}
        WHERE id NOT IN (
            SELECT id FROM (
                SELECT MIN(id) AS id FROM ${table} GROUP BY hash
            ) AS keep_rows
        )
    `);
    return result.affectedRows ?? 0;
}

async function ensureTrxHashContractUnique(conn, table) {
    const [indexes] = await conn.query(`SHOW INDEX FROM ${table}`);
    const names = new Set(indexes.map((i) => i.Key_name));

    if (names.has('uk_hash') && !names.has('uk_hash_contract')) {
        await conn.query(`ALTER TABLE ${table} DROP INDEX uk_hash`);
        console.log(`  ${table}: dropped uk_hash`);
    }

    if (!names.has('uk_hash_contract')) {
        await conn.query(
            `ALTER TABLE ${table} ADD UNIQUE KEY uk_hash_contract (hash(191), contract_type(64))`,
        );
        console.log(`  ${table}: added uk_hash_contract`);
    } else {
        console.log(`  ${table}: uk_hash_contract already exists`);
    }
}

async function ensureUniqueHash(conn, table) {
    const [indexes] = await conn.query(`SHOW INDEX FROM ${table} WHERE Key_name = 'uk_hash'`);
    if (indexes.length > 0) {
        console.log(`  ${table}: uk_hash already exists`);
        return;
    }
    await conn.query(`ALTER TABLE ${table} ADD UNIQUE KEY uk_hash (hash)`);
    console.log(`  ${table}: added uk_hash`);
}

async function main() {
    const conn = await mysql.createConnection({
        host: process.env.DB_HOST,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME,
        port: parseInt(process.env.DB_PORT || '3306', 10),
    });

    {
        const table = TRON_TRX_TRANSFERS_TABLE;
        const before = await tableStats(conn, table);
        console.log(`\n${table} before: ${before.total} rows, ${before.distinct_hashes} distinct hashes`);
        const removed = await dedupeTrxByHashAndType(conn, table);
        const after = await tableStats(conn, table);
        console.log(`  removed ${removed} duplicate rows → ${after.total} rows`);
        await ensureTrxHashContractUnique(conn, table);
    }

    {
        const table = TRON_TOKEN_TRANSFERS_TABLE;
        const before = await tableStats(conn, table);
        console.log(`\n${table} before: ${before.total} rows, ${before.distinct_hashes} distinct hashes`);
        const removed = await dedupeByHash(conn, table);
        const after = await tableStats(conn, table);
        console.log(`  removed ${removed} duplicate rows → ${after.total} rows`);
        await ensureUniqueHash(conn, table);
    }

    await conn.end();
    console.log('\nDone.');
}

main().catch((err) => {
    console.error(err.message);
    process.exit(1);
});
