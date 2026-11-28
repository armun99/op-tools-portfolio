import '../../bootstrap/loadEnv.js';
import '../../bootstrap/logRedaction.js';
import { HUGE_TRANSFERS_TABLE, TRANSFER_LIMITS_TABLE } from '../../config/tables.js';
import { db } from '../../config/database.js';
import { getMonitoringAddresses } from '../database/addressRepository.js';
import { forEachMonitoredAddress, startMonitorLoop } from '../monitoring/monitorRunner.js';
import { encryptHash, encryptTxParty, encryptContract, encryptedHashParam, encryptHugeTransferRow } from '../../utils/transactionCrypto.js';
import { fetchUtxoLatestTransactions } from './utxoLatestTransactions.js';

function normalizeBchAddress(address) {
    if (!address) return '';

    let normalized = address.trim();
    const prefix = 'bitcoincash:';

    if (normalized.toLowerCase().startsWith(prefix)) {
        normalized = normalized.slice(prefix.length);
    }

    // CashAddr (q/p...) is case-insensitive; legacy base58 (1/3...) is case-sensitive
    if (normalized.startsWith('q') || normalized.startsWith('p')) {
        return normalized.toLowerCase();
    }

    return normalized;
}

function addressesMatch(addressA, addressB) {
    return normalizeBchAddress(addressA) === normalizeBchAddress(addressB);
}

function formatAddressForStorage(address) {
    if (!address || address === 'Multiple' || address === 'Unknown') {
        return address || '';
    }

    return normalizeBchAddress(address);
}

async function getutxoData(address, limit) {
    try {
        const items = await fetchUtxoLatestTransactions('bitcoin-cash', address, {
            encodeAddress: true,
        });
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
                console.error(`   Error:`, typeof data === 'string' ? data.substring(0, 200) : JSON.stringify(data).substring(0, 200));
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

async function getBchAddresses() {
    return getMonitoringAddresses('BCH');
}

async function fetchBchLimit() {
    return new Promise((resolve) => {
        if (db.state === 'disconnected') {
            console.error('Database connection is not established. Attempting to reconnect...');
            db.connect((err) => {
                if (err) {
                    console.error('Error reconnecting to database:', err.message);
                    console.log('Using fallback BCH limit: 5');
                    resolve(5);
                    return;
                }
                console.log('Database reconnected successfully');
                executeQuery();
            });
        } else {
            executeQuery();
        }

        function executeQuery() {
            db.query(`SELECT limit_value FROM ${TRANSFER_LIMITS_TABLE} WHERE symbol = ?`, ['BCH'], (err, results) => {
                if (err) {
                    console.error('Error fetching BCH limit:', err.message);
                    console.log('Using fallback BCH limit: 5');
                    resolve(5);
                } else if (results.length === 0) {
                    console.warn(`[BCH] No limit found in ${TRANSFER_LIMITS_TABLE} for symbol BCH. Using fallback: 5`);
                    resolve(5);
                } else {
                    const limit = parseFloat(results[0].limit_value);
                    resolve(Number.isFinite(limit) ? limit : 5);
                }
            });
        }
    });
}

async function saveTransaction(item, limit, currentaddress) {
    const numericLimit = parseFloat(limit);
    const hash = item.id || item.hash;
    const recipients = item.recipients || [];
    const senders = item.senders || [];
    const fee = parseFloat(item.fee?.amount || 0);
    const tokenSymbol = 'BCH';
    const network = 'BCH';
    const contract_type = 'BCH';

    const isOutgoing = senders.some(s => addressesMatch(s.address, currentaddress));
    const isIncoming = recipients.some(r => addressesMatch(r.address, currentaddress));

    if (isOutgoing) {
        let netAmountSent = 0;
        const actualOutputs = [];

        recipients.forEach((recipient) => {
            const amount = parseFloat(recipient.value?.amount || 0);

            if (recipient.address && !addressesMatch(recipient.address, currentaddress)) {
                netAmountSent += amount;
                actualOutputs.push({
                    recipientAddress: formatAddressForStorage(recipient.address),
                    amount: amount,
                    hash: hash,
                    fee: fee
                });
            }
        });

        if (actualOutputs.length > 0) {
            const checkBchResult = await new Promise((resolve, reject) => {
                const checkSql = 'SELECT hash FROM bch WHERE hash = ?';
                db.query(checkSql, [encryptedHashParam(hash)], (err, results) => {
                    if (err) reject(err);
                    else resolve(results);
                });
            });

            const checkHugeResult = await new Promise((resolve, reject) => {
                const checkSql = `SELECT hash FROM ${HUGE_TRANSFERS_TABLE} WHERE hash = ?`;
                db.query(checkSql, [encryptedHashParam(hash)], (err, results) => {
                    if (err) reject(err);
                    else resolve(results);
                });
            });

            if ((checkBchResult && checkBchResult.length > 0) || (checkHugeResult && checkHugeResult.length > 0)) {
                // console.log(`⚠️  [BCH] Outgoing transaction ${hash.substring(0, 16)}... already exists, skipping...`);
                return;
            }

            const senderAddress = senders.length > 0
                ? (senders.length === 1 ? formatAddressForStorage(senders[0].address) : 'Multiple')
                : 'Unknown';

            if (netAmountSent > numericLimit) {
                for (const output of actualOutputs) {
                    const hugesql = `
                        INSERT INTO ${HUGE_TRANSFERS_TABLE}(hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    `;

                    await new Promise((resolve, reject) => {
                        db.query(hugesql, encryptHugeTransferRow({
                            hash: output.hash,
                            from: senderAddress || '',
                            to: output.recipientAddress || '',
                            network,
                            contract_type,
                            amount: output.amount,
                            tokenSymbol,
                            fee: output.fee,
                        }), (err, result) => {
                            if (err) {
                                console.error(`[BCH] Error during insert into hugetransfers: ${err.message} (Hash: ${output.hash.substring(0, 16)}...)`);
                                reject(err);
                            } else {
                                // console.log(`✓ [BCH] Saved outgoing large transaction: ${output.amount} BCH to ${output.recipientAddress.substring(0, 16)}... (Hash: ${output.hash.substring(0, 16)}..., ID: ${result.insertId})`);
                                resolve(result);
                            }
                        });
                    });
                }
            } else {
                for (const output of actualOutputs) {
                    const normalSql = `
                        INSERT INTO bch(hash, amount, \`from\`, \`to\`, contract_type, fee)
                        VALUES(?, ?, ?, ?, ?, ?)
                    `;

                    await new Promise((resolve, reject) => {
                        db.query(normalSql, [
                            encryptHash(output.hash),
                            output.amount,
                            encryptTxParty(senderAddress || '', 'BCH'),
                            encryptTxParty(output.recipientAddress || '', 'BCH'),
                            encryptContract(contract_type),
                            output.fee
                        ], (err, result) => {
                            if (err) {
                                console.error(`[BCH] Database error during insert into BCH table: ${err.message} (Hash: ${output.hash.substring(0, 16)}...)`);
                                reject(err);
                            } else {
                                // console.log(`✓ [BCH] Saved outgoing transaction: ${output.amount} BCH (Hash: ${output.hash.substring(0, 16)}..., ID: ${result.insertId})`);
                                resolve(result);
                            }
                        });
                    });
                }
            }
        } else {
            // console.log(`ℹ️  [BCH] Transaction ${hash.substring(0, 16)}... has no net output (all change), skipping...`);
            return;
        }
    }

    if (isIncoming && !isOutgoing) {
        const incomingOutputs = [];

        recipients.forEach((recipient) => {
            if (recipient.address && addressesMatch(recipient.address, currentaddress)) {
                const amount = parseFloat(recipient.value?.amount || 0);
                incomingOutputs.push({
                    recipientAddress: formatAddressForStorage(recipient.address),
                    amount: amount,
                    hash: hash,
                    fee: fee
                });
            }
        });

        for (const output of incomingOutputs) {
            try {
                const checkBchResult = await new Promise((resolve, reject) => {
                    const checkSql = 'SELECT hash FROM bch WHERE hash = ?';
                    db.query(checkSql, [encryptedHashParam(output.hash)], (err, results) => {
                        if (err) reject(err);
                        else resolve(results);
                    });
                });

                const checkHugeResult = await new Promise((resolve, reject) => {
                    const checkSql = `SELECT hash FROM ${HUGE_TRANSFERS_TABLE} WHERE hash = ?`;
                    db.query(checkSql, [encryptedHashParam(output.hash)], (err, results) => {
                        if (err) reject(err);
                        else resolve(results);
                    });
                });

                if ((checkBchResult && checkBchResult.length > 0) || (checkHugeResult && checkHugeResult.length > 0)) {
                    // console.log(`⚠️  [BCH] Incoming transaction ${output.hash.substring(0, 16)}... already exists, skipping...`);
                    continue;
                }

                const senderAddress = senders.length > 0
                    ? (senders.length === 1 ? formatAddressForStorage(senders[0].address) : 'Multiple')
                    : 'Unknown';

                if (output.amount > numericLimit) {
                    const hugesql = `
                        INSERT INTO ${HUGE_TRANSFERS_TABLE}(hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    `;

                    await new Promise((resolve, reject) => {
                        db.query(hugesql, encryptHugeTransferRow({
                            hash: output.hash,
                            from: senderAddress || '',
                            to: output.recipientAddress || '',
                            network,
                            contract_type,
                            amount: output.amount,
                            tokenSymbol,
                            fee: output.fee,
                        }), (err, result) => {
                            if (err) {
                                console.error(`[BCH] Error during insert into hugetransfers: ${err.message} (Hash: ${output.hash.substring(0, 16)}...)`);
                                reject(err);
                            } else {
                                // console.log(`✓ [BCH] Saved incoming large transaction: ${output.amount} BCH (Hash: ${output.hash.substring(0, 16)}..., ID: ${result.insertId})`);
                                resolve(result);
                            }
                        });
                    });
                } else {
                    const normalSql = `
                        INSERT INTO bch(hash, amount, \`from\`, \`to\`, contract_type, fee)
                        VALUES(?, ?, ?, ?, ?, ?)
                    `;

                    await new Promise((resolve, reject) => {
                        db.query(normalSql, [
                            encryptHash(output.hash),
                            output.amount,
                            encryptTxParty(senderAddress || '', 'BCH'),
                            encryptTxParty(output.recipientAddress || '', 'BCH'),
                            encryptContract(contract_type),
                            output.fee
                        ], (err, result) => {
                            if (err) {
                                console.error(`[BCH] Database error during insert into BCH table: ${err.message} (Hash: ${output.hash.substring(0, 16)}...)`);
                                reject(err);
                            } else {
                                // console.log(`✓ [BCH] Saved incoming transaction: ${output.amount} BCH (Hash: ${output.hash.substring(0, 16)}..., ID: ${result.insertId})`);
                                resolve(result);
                            }
                        });
                    });
                }
            } catch (error) {
                console.error(`[BCH] Error processing incoming transaction ${output.hash?.substring(0, 16)}...:`, error.message);
                continue;
            }
        }
    }
}

async function processAddressesWithDelay(tokenTransferLimits) {
    await forEachMonitoredAddress(
        { network: 'BCH', checker: 'bch', delayMs: 1500, concurrency: 2 },
        async (address) => {
            await getutxoData(address, tokenTransferLimits);
        },
    );
}

async function startMonitoring() {
    try {
        const tokenTransferLimits = await fetchBchLimit();
        await processAddressesWithDelay(tokenTransferLimits);
    } catch (error) {
        console.error('Error in BCH monitoring cycle:', error);
    }
}

export const initbch = (gapMs = parseInt(process.env.BCH_CYCLE_GAP_MS || '1800000', 10) || 1800000) => {
    console.log(`[BCH] init: mode=per-address (CryptoAPIs) gapMs=${gapMs}`);
    startMonitorLoop({
        name: 'BCH',
        run: startMonitoring,
        gapMs,
        initialDelayMs: 16000,
    });
};


