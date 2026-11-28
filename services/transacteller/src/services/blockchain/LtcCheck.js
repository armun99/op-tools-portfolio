import '../../bootstrap/logRedaction.js';
import { maskAddress } from '../../utils/logRedaction.js';
import { HUGE_TRANSFERS_TABLE, TRANSFER_LIMITS_TABLE } from '../../config/tables.js';
import { db } from '../../config/database.js';
import { startMonitorLoop } from '../monitoring/monitorRunner.js';
import {
    encryptHash,
    encryptTxParty,
    encryptContract,
    encryptedHashParam,
    encryptHugeTransferRow,
} from '../../utils/transactionCrypto.js';
import { fetchUtxoLatestTransactions } from './utxoLatestTransactions.js';

/**
 * LTC via CryptoAPIs addresses-latest (one call per watched address).
 * Block scan / Esplora removed — too expensive or unstable.
 */
const CYCLE_GAP_MS =
    parseInt(process.env.LTC_CYCLE_GAP_MS || process.env.LTC_CYCLE_SUCCESS_MS || '1800000', 10) ||
    1800000;

const TABLE = 'ltc';
const NETWORK = 'LTC';
const CHECKER = 'ltc';

const isTransientDbError = (err) => {
    const code = err?.code || '';
    const msg = String(err?.message || '');
    return (
        code === 'PROTOCOL_CONNECTION_LOST' ||
        code === 'ECONNRESET' ||
        code === 'ECONNREFUSED' ||
        code === 'ETIMEDOUT' ||
        code === 'POOL_CLOSED' ||
        msg.includes('closed state') ||
        msg.includes('ECONNRESET')
    );
};

const queryAsync = (sql, params = [], attempt = 0) =>
    new Promise((resolve, reject) => {
        db.query(sql, params, (err, results) => {
            if (!err) {
                resolve(results);
                return;
            }
            if (attempt < 2 && isTransientDbError(err)) {
                setTimeout(() => {
                    queryAsync(sql, params, attempt + 1).then(resolve, reject);
                }, 400 * (attempt + 1));
                return;
            }
            reject(err);
        });
    });

async function fetchLtcLimit() {
    try {
        const results = await queryAsync(
            `SELECT limit_value FROM ${TRANSFER_LIMITS_TABLE} WHERE symbol = ?`,
            ['LTC'],
        );
        if (!results || results.length === 0) return 5;
        return results[0].limit_value;
    } catch (err) {
        console.error('Error fetching LTC limit:', err.message);
        console.log('Using fallback LTC limit: 5');
        return 5;
    }
}

/**
 * Save one shaped tx for one watched address.
 * Below limit → ltc table; over limit → huge transfers.
 */
async function saveTransaction(item, limit, currentaddress) {
    const hash = item.id || item.hash;
    const recipients = item.recipients || [];
    const senders = item.senders || [];
    const fee = parseFloat(item.fee?.amount || 0);
    const tokenSymbol = 'LTC';
    const network = NETWORK;
    const contract_type = 'LTC';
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

        if (actualOutputs.length === 0) return;

        const checkLtc = await queryAsync(`SELECT hash FROM ${TABLE} WHERE hash = ?`, [
            encryptedHashParam(hash),
        ]);
        const checkHuge = await queryAsync(
            `SELECT hash FROM ${HUGE_TRANSFERS_TABLE} WHERE hash = ?`,
            [encryptedHashParam(hash)],
        );
        if ((checkLtc && checkLtc.length > 0) || (checkHuge && checkHuge.length > 0)) {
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
                await queryAsync(
                    `INSERT INTO ${HUGE_TRANSFERS_TABLE}(hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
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
                    `✓ [LTC] LARGE out → ${HUGE_TRANSFERS_TABLE}: ${output.amount} LTC to ${maskAddress(output.recipientAddress)} (${String(output.hash).slice(0, 16)}…)`,
                );
            }
        } else {
            for (const output of actualOutputs) {
                await queryAsync(
                    `INSERT INTO ${TABLE}(hash, amount, \`from\`, \`to\`, contract_type, fee)
                     VALUES(?, ?, ?, ?, ?, ?)`,
                    [
                        encryptHash(output.hash),
                        output.amount,
                        encryptTxParty(senderAddress || '', 'LTC'),
                        encryptTxParty(output.recipientAddress || '', 'LTC'),
                        encryptContract(contract_type),
                        output.fee,
                    ],
                );
                console.log(
                    `✓ [LTC] out → ${TABLE}: ${output.amount} LTC (limit ${limit}, ${String(output.hash).slice(0, 16)}…)`,
                );
            }
        }
        return;
    }

    if (isIncoming && !isOutgoing) {
        const incomingOutputs = [];
        recipients.forEach((recipient) => {
            if (recipient.address && recipient.address.toLowerCase() === normalizedAddress) {
                incomingOutputs.push({
                    recipientAddress: recipient.address,
                    amount: parseFloat(recipient.value?.amount || 0),
                    hash,
                    fee,
                });
            }
        });

        for (const output of incomingOutputs) {
            try {
                const checkLtc = await queryAsync(`SELECT hash FROM ${TABLE} WHERE hash = ?`, [
                    encryptedHashParam(output.hash),
                ]);
                const checkHuge = await queryAsync(
                    `SELECT hash FROM ${HUGE_TRANSFERS_TABLE} WHERE hash = ?`,
                    [encryptedHashParam(output.hash)],
                );
                if ((checkLtc && checkLtc.length > 0) || (checkHuge && checkHuge.length > 0)) {
                    continue;
                }

                const senderAddress =
                    senders.length > 0
                        ? senders.length === 1
                            ? senders[0].address
                            : 'Multiple'
                        : 'Unknown';

                if (output.amount > limit) {
                    await queryAsync(
                        `INSERT INTO ${HUGE_TRANSFERS_TABLE}(hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
                         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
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
                        `✓ [LTC] LARGE in → ${HUGE_TRANSFERS_TABLE}: ${output.amount} LTC (${String(output.hash).slice(0, 16)}…)`,
                    );
                } else {
                    await queryAsync(
                        `INSERT INTO ${TABLE}(hash, amount, \`from\`, \`to\`, contract_type, fee)
                         VALUES(?, ?, ?, ?, ?, ?)`,
                        [
                            encryptHash(output.hash),
                            output.amount,
                            encryptTxParty(senderAddress || '', 'LTC'),
                            encryptTxParty(output.recipientAddress || '', 'LTC'),
                            encryptContract(contract_type),
                            output.fee,
                        ],
                    );
                    console.log(
                        `✓ [LTC] in → ${TABLE}: ${output.amount} LTC (${String(output.hash).slice(0, 16)}…)`,
                    );
                }
            } catch (error) {
                console.error(
                    `[LTC] Error processing incoming ${String(output.hash).slice(0, 16)}…:`,
                    error.message,
                );
            }
        }
    }
}


async function getutxoData(address, limit) {
    const items = await fetchUtxoLatestTransactions('litecoin', address);
    for (const item of items) {
        await saveTransaction(item, limit, address);
    }
}

async function startMonitoring() {
    try {
        const limit = await fetchLtcLimit();
        console.log(`[LTC] Per-address CryptoAPIs cycle — limit: ${limit} LTC`);
        const { forEachMonitoredAddress } = await import('../monitoring/monitorRunner.js');
        await forEachMonitoredAddress(
            { network: NETWORK, checker: CHECKER, delayMs: 1500, concurrency: 2 },
            async (address) => {
                console.log(`[LTC] Address poll ${maskAddress(address)}`);
                await getutxoData(address, limit);
            },
        );
        console.log('[LTC] Per-address cycle complete.');
    } catch (error) {
        console.error('Error in LTC monitoring cycle:', error?.message || error);
    }
}

export const initltc = (gapMs = CYCLE_GAP_MS) => {
    console.log(`[LTC] init: mode=per-address (CryptoAPIs) gapMs=${gapMs}`);
    startMonitorLoop({
        name: 'LTC',
        run: startMonitoring,
        gapMs,
        initialDelayMs: 14000,
    });
};

/** @deprecated Block scan removed. */
export async function runLtcBlockScanOnce() {
    throw new Error(
        'LTC block scan was removed. Use CryptoAPIs per-address monitoring (initltc / LTC_CYCLE_GAP_MS).',
    );
}
