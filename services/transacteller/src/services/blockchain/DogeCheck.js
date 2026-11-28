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

/** Pause between full address sweeps (default 30 minutes). */
const CYCLE_GAP_MS = parseInt(process.env.DOGE_CYCLE_GAP_MS || '1800000', 10) || 1800000;

const CHAIN = 'dogecoin';
const NETWORK = 'DOGE';
const CHECKER = 'doge';
const TABLE = 'doge';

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

async function fetchDogeLimit() {
    try {
        const results = await queryAsync(
            `SELECT limit_value FROM ${TRANSFER_LIMITS_TABLE} WHERE symbol = ?`,
            ['DOGE'],
        );
        if (!results || results.length === 0) return 0.05;
        return results[0].limit_value;
    } catch (err) {
        console.error('Error fetching DOGE limit:', err.message);
        console.log('Using fallback DOGE limit: 0.05');
        return 0.05;
    }
}

/**
 * Save one address-latest-shaped tx for one watched address.
 * Below limit → doge table; over limit → huge transfers.
 */
async function saveTransaction(item, limit, currentaddress) {
    const hash = item.id || item.hash;
    const recipients = item.recipients || [];
    const senders = item.senders || [];
    const fee = parseFloat(item.fee?.amount || 0);
    const tokenSymbol = 'DOGE';
    const network = NETWORK;
    const contract_type = 'DOGE';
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

        const checkDogeResult = await queryAsync(`SELECT hash FROM ${TABLE} WHERE hash = ?`, [
            encryptedHashParam(hash),
        ]);
        const checkHugeResult = await queryAsync(
            `SELECT hash FROM ${HUGE_TRANSFERS_TABLE} WHERE hash = ?`,
            [encryptedHashParam(hash)],
        );
        if (
            (checkDogeResult && checkDogeResult.length > 0) ||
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
                    `✓ [DOGE] LARGE out → ${HUGE_TRANSFERS_TABLE}: ${output.amount} DOGE to ${maskAddress(output.recipientAddress)} (${String(output.hash).slice(0, 16)}…)`,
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
                        encryptTxParty(senderAddress || '', 'DOGE'),
                        encryptTxParty(output.recipientAddress || '', 'DOGE'),
                        encryptContract(contract_type),
                        output.fee,
                    ],
                );
                console.log(
                    `✓ [DOGE] out → ${TABLE}: ${output.amount} DOGE (limit ${limit}, ${String(output.hash).slice(0, 16)}…)`,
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
                const checkDogeResult = await queryAsync(
                    `SELECT hash FROM ${TABLE} WHERE hash = ?`,
                    [encryptedHashParam(output.hash)],
                );
                const checkHugeResult = await queryAsync(
                    `SELECT hash FROM ${HUGE_TRANSFERS_TABLE} WHERE hash = ?`,
                    [encryptedHashParam(output.hash)],
                );
                if (
                    (checkDogeResult && checkDogeResult.length > 0) ||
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
                        `✓ [DOGE] LARGE in → ${HUGE_TRANSFERS_TABLE}: ${output.amount} DOGE (${String(output.hash).slice(0, 16)}…)`,
                    );
                } else {
                    await queryAsync(
                        `INSERT INTO ${TABLE}(hash, amount, \`from\`, \`to\`, contract_type, fee)
                         VALUES(?, ?, ?, ?, ?, ?)`,
                        [
                            encryptHash(output.hash),
                            output.amount,
                            encryptTxParty(senderAddress || '', 'DOGE'),
                            encryptTxParty(output.recipientAddress || '', 'DOGE'),
                            encryptContract(contract_type),
                            output.fee,
                        ],
                    );
                    console.log(
                        `✓ [DOGE] in → ${TABLE}: ${output.amount} DOGE (${String(output.hash).slice(0, 16)}…)`,
                    );
                }
            } catch (error) {
                console.error(
                    `[DOGE] Error processing incoming ${String(output.hash).slice(0, 16)}…:`,
                    error.message,
                );
            }
        }
    }
}

async function getutxoData(address, limit) {
    const items = await fetchUtxoLatestTransactions(CHAIN, address);
    for (const item of items) {
        await saveTransaction(item, limit, address);
    }
}

async function startMonitoring() {
    try {
        const limit = await fetchDogeLimit();
        console.log(`[DOGE] Per-address CryptoAPIs cycle — limit: ${limit} DOGE`);
        const { forEachMonitoredAddress } = await import('../monitoring/monitorRunner.js');
        await forEachMonitoredAddress(
            { network: NETWORK, checker: CHECKER, delayMs: 1500, concurrency: 2 },
            async (address) => {
                console.log(`[DOGE] Address poll ${maskAddress(address)}`);
                await getutxoData(address, limit);
            },
        );
        console.log('[DOGE] Per-address cycle complete.');
    } catch (error) {
        console.error('Error in DOGE monitoring cycle:', error?.message || error);
    }
}

export const initdoge = (gapMs = CYCLE_GAP_MS) => {
    console.log(`[DOGE] init: mode=per-address (CryptoAPIs) gapMs=${gapMs}`);
    startMonitorLoop({
        name: 'DOGE',
        run: startMonitoring,
        gapMs,
        initialDelayMs: 12000,
    });
};

/** @deprecated Block scan removed. */
export async function runDogeBlockScanOnce() {
    throw new Error(
        'DOGE block scan was removed. Use CryptoAPIs per-address monitoring (initdoge / DOGE_CYCLE_GAP_MS).',
    );
}
