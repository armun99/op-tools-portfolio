import '../../bootstrap/loadEnv.js';
import { HUGE_TRANSFERS_TABLE, TRANSFER_LIMITS_TABLE } from '../../config/tables.js';
import { db } from '../../config/database.js';
import { getMonitoringAddresses } from '../database/addressRepository.js';
import { forEachMonitoredAddress, startMonitorLoop } from '../monitoring/monitorRunner.js';
import {
    encryptHash,
    encryptTxParty,
    encryptContract,
    encryptedHashParam,
    encryptHugeTransferRow,
} from '../../utils/transactionCrypto.js';
import { fetchUtxoLatestTransactions } from './utxoLatestTransactions.js';

const DASH_TABLE = 'dash';
let tableReady = false;

const queryAsync = (sql, params = []) =>
    new Promise((resolve, reject) => {
        db.query(sql, params, (err, results) => {
            if (err) reject(err);
            else resolve(results);
        });
    });

async function ensureDashTable() {
    if (tableReady) return;
    await queryAsync(`
        CREATE TABLE IF NOT EXISTS \`${DASH_TABLE}\` (
            id INT AUTO_INCREMENT PRIMARY KEY,
            hash VARCHAR(512) NOT NULL,
            amount DECIMAL(30, 8) NOT NULL,
            \`from\` VARCHAR(512) NULL,
            \`to\` VARCHAR(512) NULL,
            contract_type VARCHAR(100) NULL,
            fee DECIMAL(18, 9) NULL,
            created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uk_dash_hash (hash)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    tableReady = true;
}

async function getutxoData(address, limit) {
    try {
        const items = await fetchUtxoLatestTransactions('dash', address);
        for (const item of items) {
            await saveTransaction(item, limit, address);
        }
    } catch (error) {
        if (error.response) {
            const status = error.response.status;
            const data = error.response.data;
            if (typeof data === 'string' && data.includes('<!DOCTYPE html>')) {
                console.error(`❌ CryptoAPIs API returned HTML error page (${status}) for address ${address}`);
            } else {
                console.error(`❌ API error for address ${address}: Status ${status}`);
                console.error(
                    `   Error:`,
                    typeof data === 'string' ? data.substring(0, 200) : JSON.stringify(data).substring(0, 200),
                );
            }
        } else if (error.request) {
            console.error(`❌ Network error: No response received from API for address ${address}`);
            console.error(`   Error:`, error.message);
        } else {
            console.error(`❌ Error fetching data for address ${address}:`, error.message);
        }
        throw error;
    }
}

async function fetchDashLimit() {
    return new Promise((resolve) => {
        const executeQuery = () => {
            db.query(
                `SELECT limit_value FROM ${TRANSFER_LIMITS_TABLE} WHERE symbol = ?`,
                ['DASH'],
                (err, results) => {
                    if (err) {
                        console.error('Error fetching DASH limit:', err.message);
                        console.log('Using fallback DASH limit: 5');
                        resolve(5);
                    } else if (!results || results.length === 0) {
                        resolve(5);
                    } else {
                        resolve(results[0].limit_value);
                    }
                },
            );
        };

        if (db.state === 'disconnected') {
            console.error('Database connection is not established. Attempting to reconnect...');
            db.connect((err) => {
                if (err) {
                    console.error('Error reconnecting to database:', err.message);
                    console.log('Using fallback DASH limit: 5');
                    resolve(5);
                    return;
                }
                console.log('Database reconnected successfully');
                executeQuery();
            });
        } else {
            executeQuery();
        }
    });
}

async function saveTransaction(item, limit, currentaddress) {
    const hash = item.id || item.hash || item.transactionId;
    const recipients = item.recipients || [];
    const senders = item.senders || [];
    const fee = parseFloat(item.fee?.amount || 0);
    const tokenSymbol = 'DASH';
    const network = 'DASH';
    const contract_type = 'DASH';
    const normalizedAddress = currentaddress.toLowerCase();

    const isOutgoing = senders.some((s) => s.address?.toLowerCase() === normalizedAddress);
    const isIncoming = recipients.some((r) => r.address?.toLowerCase() === normalizedAddress);

    if (isOutgoing) {
        let netAmountSent = 0;
        const actualOutputs = [];

        recipients.forEach((recipient) => {
            const recipientAddress = recipient.address?.toLowerCase();
            const amount = parseFloat(recipient.value?.amount || 0);

            if (recipientAddress && recipientAddress !== normalizedAddress) {
                netAmountSent += amount;
                actualOutputs.push({
                    recipientAddress: recipient.address,
                    amount,
                    hash,
                    fee,
                });
            }
        });

        if (actualOutputs.length > 0) {
            const checkDashResult = await queryAsync(`SELECT hash FROM ${DASH_TABLE} WHERE hash = ?`, [
                encryptedHashParam(hash),
            ]);
            const checkHugeResult = await queryAsync(
                `SELECT hash FROM ${HUGE_TRANSFERS_TABLE} WHERE hash = ?`,
                [encryptedHashParam(hash)],
            );

            if (
                (checkDashResult && checkDashResult.length > 0) ||
                (checkHugeResult && checkHugeResult.length > 0)
            ) {
                return;
            }

            const senderAddress =
                senders.length > 0
                    ? senders.length === 1
                        ? senders[0].address
                        : 'Multiple'
                    : 'Unknown';

            if (netAmountSent > limit) {
                for (const output of actualOutputs) {
                    const hugesql = `
                        INSERT INTO ${HUGE_TRANSFERS_TABLE}(hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    `;
                    await queryAsync(
                        hugesql,
                        encryptHugeTransferRow({
                            hash: output.hash,
                            from: senderAddress || '',
                            to: output.recipientAddress || '',
                            network,
                            contract_type,
                            amount: output.amount,
                            tokenSymbol,
                            fee: output.fee,
                        }),
                    );
                    console.log(
                        `✓ [DASH] Saved outgoing LARGE tx → ${HUGE_TRANSFERS_TABLE}: ${output.amount} DASH (hash: ${String(output.hash).substring(0, 16)}...)`,
                    );
                }
            } else {
                for (const output of actualOutputs) {
                    await queryAsync(
                        `INSERT INTO ${DASH_TABLE}(hash, amount, \`from\`, \`to\`, contract_type, fee)
                         VALUES(?, ?, ?, ?, ?, ?)`,
                        [
                            encryptHash(output.hash),
                            output.amount,
                            encryptTxParty(senderAddress || '', 'DASH'),
                            encryptTxParty(output.recipientAddress || '', 'DASH'),
                            encryptContract(contract_type),
                            output.fee,
                        ],
                    );
                }
            }
        } else {
            console.log(
                `ℹ️  [DASH] Transaction ${String(hash).substring(0, 16)}... has no net output (all change), skipping...`,
            );
            return;
        }
    }

    if (isIncoming && !isOutgoing) {
        const incomingOutputs = [];

        recipients.forEach((recipient) => {
            if (recipient.address && recipient.address.toLowerCase() === normalizedAddress) {
                const amount = parseFloat(recipient.value?.amount || 0);
                incomingOutputs.push({
                    recipientAddress: recipient.address,
                    amount,
                    hash,
                    fee,
                });
            }
        });

        for (const output of incomingOutputs) {
            try {
                const checkDashResult = await queryAsync(`SELECT hash FROM ${DASH_TABLE} WHERE hash = ?`, [
                    encryptedHashParam(output.hash),
                ]);
                const checkHugeResult = await queryAsync(
                    `SELECT hash FROM ${HUGE_TRANSFERS_TABLE} WHERE hash = ?`,
                    [encryptedHashParam(output.hash)],
                );

                if (
                    (checkDashResult && checkDashResult.length > 0) ||
                    (checkHugeResult && checkHugeResult.length > 0)
                ) {
                    continue;
                }

                const senderAddress =
                    senders.length > 0
                        ? senders.length === 1
                            ? senders[0].address
                            : 'Multiple'
                        : 'Unknown';

                if (output.amount > limit) {
                    const hugesql = `
                        INSERT INTO ${HUGE_TRANSFERS_TABLE}(hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    `;
                    await queryAsync(
                        hugesql,
                        encryptHugeTransferRow({
                            hash: output.hash,
                            from: senderAddress || '',
                            to: output.recipientAddress || '',
                            network,
                            contract_type,
                            amount: output.amount,
                            tokenSymbol,
                            fee: output.fee,
                        }),
                    );
                    console.log(
                        `✓ [DASH] Saved incoming LARGE tx → ${HUGE_TRANSFERS_TABLE}: ${output.amount} DASH (hash: ${String(output.hash).substring(0, 16)}...)`,
                    );
                } else {
                    await queryAsync(
                        `INSERT INTO ${DASH_TABLE}(hash, amount, \`from\`, \`to\`, contract_type, fee)
                         VALUES(?, ?, ?, ?, ?, ?)`,
                        [
                            encryptHash(output.hash),
                            output.amount,
                            encryptTxParty(senderAddress || '', 'DASH'),
                            encryptTxParty(output.recipientAddress || '', 'DASH'),
                            encryptContract(contract_type),
                            output.fee,
                        ],
                    );
                    console.log(
                        `✓ [DASH] Saved incoming tx → dash table: ${output.amount} DASH (hash: ${String(output.hash).substring(0, 16)}...)`,
                    );
                }
            } catch (error) {
                console.error(
                    `[DASH] Error processing incoming transaction ${String(output.hash).substring(0, 16)}...:`,
                    error.message,
                );
            }
        }
    }
}

async function processAddressesWithDelay(tokenTransferLimits) {
    await forEachMonitoredAddress(
        { network: 'DASH', checker: 'dash', delayMs: 1500, concurrency: 2 },
        async (address) => {
            await getutxoData(address, tokenTransferLimits);
        },
    );
}

async function startMonitoring() {
    try {
        await ensureDashTable();
        const tokenTransferLimits = await fetchDashLimit();
        await processAddressesWithDelay(tokenTransferLimits);
    } catch (error) {
        console.error('Error in DASH monitoring cycle:', error?.message || error);
    }
}

export const initdash = (gapMs = parseInt(process.env.DASH_CYCLE_GAP_MS || '1800000', 10) || 1800000) => {
    console.log(`[DASH] init: mode=per-address (CryptoAPIs) gapMs=${gapMs}`);
    startMonitorLoop({
        name: 'DASH',
        run: startMonitoring,
        gapMs,
        initialDelayMs: 18000,
    });
};

export async function getDashAddresses() {
    return getMonitoringAddresses('DASH');
}
