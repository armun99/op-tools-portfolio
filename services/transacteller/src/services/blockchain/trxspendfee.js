import { db } from '../../config/database.js';
import { encryptHash, encryptTxParty } from '../../utils/transactionCrypto.js';
import { fetchTrxTransfers } from './tronscanClient.js';

async function getTrxTransactions(address) {
    try {
        const data = await fetchTrxTransfers(address, { limit: 20 });
        const transactions = data.data || [];

        if (transactions.length === 0) {
            return;
        }

        transactions.forEach((transaction) => {
            saveTransaction(transaction);
        });
    } catch (error) {
        console.error('[TRX spend fee] Error fetching transfer data:', error.message);
    }
}

function saveTransaction(transaction) {
    const sqlOriginalTable = `
    INSERT INTO spendtrxfee  (hash, \`from\`, \`to\`, amount, contract_type)
    VALUES (?, ?, ?, ?, ?)`;

    const normalAmount = transaction.amount / 1000000;
    db.query(
        sqlOriginalTable,
        [
            encryptHash(transaction.hash),
            encryptTxParty(transaction.from, 'TRON'),
            encryptTxParty(transaction.to || '', 'TRON'),
            normalAmount,
            transaction.contract_type || '',
        ],
        (err) => {
            if (err) {
                console.error('[TRX spend fee] Database error during insert:', err.message);
            }
        }
    );
}

export const monitorfeeaddresstrx = (address, cycle) => {
    setInterval(() => {
        getTrxTransactions(address);
    }, cycle);
};
