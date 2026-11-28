import {
    HUGE_TRANSFERS_TABLE,
    TRANSFER_LIMITS_TABLE,
    TRON_TOKEN_TRANSFERS_TABLE,
} from '../../config/tables.js';
import { db } from '../../config/database.js';
import { encryptHash, encryptTxParty } from '../../utils/transactionCrypto.js';
import { fetchTrc20Transfers } from './tronscanClient.js';
import { tronHugeTransferParams } from './tronTransferHelpers.js';

const USDT_TRC20 = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';

export async function fetchUsdtLimit() {
    return new Promise((resolve, reject) => {
        db.query(
            `SELECT limit_value FROM ${TRANSFER_LIMITS_TABLE} WHERE symbol = 'USDT'`,
            (err, results) => {
                if (err) reject(err);
                else resolve(results[0]?.limit_value ?? 0);
            }
        );
    });
}

function saveTrc20Transaction(transaction, currentAddress, usdtLimit, trc20Id, tokenSymbol) {
    if (transaction.to.toLowerCase() === currentAddress.toLowerCase()) {
        return;
    }

    const limitInSun = usdtLimit * 1000000;
    const normalAmount = transaction.amount / 1000000;
    const tokenContract = transaction.id || trc20Id;

    if (transaction.amount > limitInSun) {
        db.query(
            `INSERT IGNORE INTO ${HUGE_TRANSFERS_TABLE} (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            tronHugeTransferParams({
                hash: transaction.hash,
                from: transaction.from.toLowerCase(),
                to: transaction.to.toLowerCase(),
                contract_type: tokenContract,
                amount: normalAmount,
                tokenSymbol,
                fee: transaction.amount || '',
            }),
            (err) => {
                if (err) console.error(`[TRC20] Database error during insert huge ${tokenSymbol} transfer:`, err.message);
            }
        );
        return;
    }

    db.query(
        `INSERT IGNORE INTO ${TRON_TOKEN_TRANSFERS_TABLE} (hash, \`from\`, \`to\`, amount, token_symbol, token_contract)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
            encryptHash(transaction.hash),
            encryptTxParty(transaction.from, 'TRON'),
            encryptTxParty(transaction.to || '', 'TRON'),
            normalAmount,
            tokenSymbol,
            tokenContract,
        ],
        (err) => {
            if (err) console.error(`[TRC20] Database error during insert ${tokenSymbol} transfer:`, err.message);
        }
    );
}

export async function monitorTrc20ForAddress(address, usdtLimit, trc20Id = USDT_TRC20, tokenSymbol = 'USDT') {
    const data = await fetchTrc20Transfers(address, trc20Id);
    applyTrc20Transfers(address, data?.data || [], usdtLimit, trc20Id, tokenSymbol);
}

/** Apply already-fetched TRC20 transfers (e.g. from QuickNode shared scan). */
export function applyTrc20Transfers(
    address,
    transactions,
    usdtLimit,
    trc20Id = USDT_TRC20,
    tokenSymbol = 'USDT',
) {
    for (const transaction of transactions || []) {
        saveTrc20Transaction(transaction, address, usdtLimit, trc20Id, tokenSymbol);
    }
}

export { USDT_TRC20 };
