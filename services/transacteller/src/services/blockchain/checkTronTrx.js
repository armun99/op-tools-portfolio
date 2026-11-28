import {
    HUGE_TRANSFERS_TABLE,
    TRANSFER_LIMITS_TABLE,
    TRON_TRX_TRANSFERS_TABLE,
} from '../../config/tables.js';
import { db } from '../../config/database.js';
import { getMonitoringAddresses } from '../database/addressRepository.js';
import { encryptHash, encryptTxParty } from '../../utils/transactionCrypto.js';
import { fetchTrxTransfers } from './tronscanClient.js';
import { tronHugeTransferParams } from './tronTransferHelpers.js';

const queryAsync = (sql, params = []) =>
    new Promise((resolve, reject) => {
        db.query(sql, params, (err, results) => {
            if (err) reject(err);
            else resolve(results);
        });
    });

let schemaReady = false;

/**
 * TronScan returns TransferContract + FeeContract as TWO rows with the SAME tx hash.
 * Unique(hash) alone dropped FeeContract rows (~0.268 TRX). Unique must be (hash, contract_type).
 */
export async function ensureTronTrxTransferSchema() {
    if (schemaReady) return;
    const table = TRON_TRX_TRANSFERS_TABLE;

    const indexes = await queryAsync(`SHOW INDEX FROM \`${table}\``);
    const hasOld = indexes.some((i) => i.Key_name === 'uk_hash');
    const hasNew = indexes.some((i) => i.Key_name === 'uk_hash_contract');

    if (hasOld && !hasNew) {
        try {
            await queryAsync(`ALTER TABLE \`${table}\` DROP INDEX \`uk_hash\``);
            console.log(`[TRX] Dropped ${table}.uk_hash (blocked FeeContract storage)`);
        } catch (err) {
            console.warn(`[TRX] Drop uk_hash: ${err.message}`);
        }
    }

    if (!hasNew) {
        try {
            await queryAsync(
                `ALTER TABLE \`${table}\`
                 ADD UNIQUE KEY \`uk_hash_contract\` (\`hash\`(191), \`contract_type\`(64))`,
            );
            console.log(`[TRX] Added ${table}.uk_hash_contract — FeeContract + Transfer can coexist`);
        } catch (err) {
            if (!String(err.message).toLowerCase().includes('duplicate')) {
                console.warn(`[TRX] Add uk_hash_contract: ${err.message}`);
            }
        }
    }

    schemaReady = true;
}

export async function fetchTrxLimit() {
    return new Promise((resolve, reject) => {
        db.query(
            `SELECT limit_value FROM ${TRANSFER_LIMITS_TABLE} WHERE symbol = 'TRX'`,
            (err, results) => {
                if (err) reject(err);
                else resolve(results[0]?.limit_value ?? 0);
            }
        );
    });
}

function saveTrxTransaction(transaction, currentAddress, trxLimit) {
    if (transaction.to?.toLowerCase() === currentAddress.toLowerCase()) {
        return;
    }

    const tronLimit = trxLimit * 1000000;
    const normalAmount = transaction.amount / 1000000;
    const contractType = transaction.contract_type || '';

    // FeeContract has no useful "to" for income filter — still store (fee paid by from)
    if (contractType === 'FeeContract') {
        db.query(
            `INSERT IGNORE INTO ${TRON_TRX_TRANSFERS_TABLE} (hash, \`from\`, \`to\`, amount, contract_type)
             VALUES (?, ?, ?, ?, ?)`,
            [
                encryptHash(transaction.hash),
                encryptTxParty(transaction.from, 'TRON'),
                encryptTxParty(transaction.to || '', 'TRON'),
                normalAmount,
                contractType,
            ],
            (err) => {
                if (err) console.error('[TRX] Database error during insert FeeContract:', err.message);
            },
        );
        return;
    }

    if (transaction.amount > tronLimit) {
        db.query(
            `INSERT IGNORE INTO ${HUGE_TRANSFERS_TABLE} (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            tronHugeTransferParams({
                hash: transaction.hash,
                from: transaction.from,
                to: transaction.to,
                contract_type: contractType,
                amount: normalAmount,
                tokenSymbol: 'TRX',
                fee: normalAmount,
            }),
            (err) => {
                if (err) console.error('[TRX] Database error during insert huge transfer:', err.message);
            }
        );
        return;
    }

    db.query(
        `INSERT IGNORE INTO ${TRON_TRX_TRANSFERS_TABLE} (hash, \`from\`, \`to\`, amount, contract_type)
         VALUES (?, ?, ?, ?, ?)`,
        [
            encryptHash(transaction.hash),
            encryptTxParty(transaction.from, 'TRON'),
            encryptTxParty(transaction.to || '', 'TRON'),
            normalAmount,
            contractType,
        ],
        (err) => {
            if (err) console.error('[TRX] Database error during insert trx transfer:', err.message);
        }
    );
}

export async function monitorTrxForAddress(address, trxLimit) {
    await ensureTronTrxTransferSchema();
    const data = await fetchTrxTransfers(address);
    applyTrxTransfers(address, data?.data || [], trxLimit);
}

/** Apply already-fetched TRX transfers (e.g. from QuickNode shared scan). */
export function applyTrxTransfers(address, transactions, trxLimit) {
    void ensureTronTrxTransferSchema().catch((err) => {
        console.warn('[TRX] schema ensure:', err.message);
    });
    for (const transaction of transactions || []) {
        saveTrxTransaction(transaction, address, trxLimit);
    }
}

export async function getTrxMonitoringAddresses() {
    return getMonitoringAddresses('TRX');
}
