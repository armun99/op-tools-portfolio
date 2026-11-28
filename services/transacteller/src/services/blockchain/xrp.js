import axios from 'axios';
import { HUGE_TRANSFERS_TABLE, TRANSFER_LIMITS_TABLE } from '../../config/tables.js';
import { db } from '../../config/database.js';
import { forEachMonitoredAddress, startMonitorLoop } from '../monitoring/monitorRunner.js';
import { encryptHugeTransferRow } from '../../utils/transactionCrypto.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const limitsPath = path.join(__dirname, '..', '..', '..', 'limits.json');
const tokenTransferLimits = JSON.parse(fs.readFileSync(limitsPath, 'utf8'));

async function fetchXrpLimit() {
    return new Promise((resolve, reject) => {
        db.query(`SELECT limit_value FROM ${TRANSFER_LIMITS_TABLE} WHERE symbol = ?`, ['XRP'], (err, results) => {
            if (err) {
                reject(err);
            } else if (results.length === 0) {
                resolve(tokenTransferLimits.XRP ?? 498);
            } else {
                resolve(results[0].limit_value);
            }
        });
    });
}

async function getXRPTransactions(address, addressName, xrpLimit) {
    try {
        const response = await axios.post('https://s1.ripple.com:51234/', {
            method: 'account_tx',
            params: [{
                account: address,
                ledger_index_min: -1,
                ledger_index_max: -1,
                limit: 15,
                binary: false,
                forward: false,
            }],
        });

        const transactions = response.data.result.transactions;

        if (!transactions || transactions.length === 0) {
            return;
        }

        for (const txObj of transactions) {
            const tx = txObj.tx;
            saveTransaction(tx.hash, tx.Amount, tx.Account, tx.Destination, address, addressName, xrpLimit);
        }
    } catch (error) {
        console.error('Error fetching XRP transactions:', error.response ? error.response.data : error.message);
        throw error;
    }
}

function saveTransaction(hash, amount, from, to, currentAddress, addressName, xrpLimit) {
    if (!to || to.toLowerCase() === currentAddress.toLowerCase()) {
        return;
    }
    const amountInXRP = amount / 1000000;
    if (amountInXRP > xrpLimit) {
        const sqlHugeAmount = `
        INSERT INTO ${HUGE_TRANSFERS_TABLE} (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type , fee, network)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;

        db.query(sqlHugeAmount, encryptHugeTransferRow({
            hash,
            from: addressName || from,
            to,
            network: 'XRP',
            contract_type: from,
            amount: amountInXRP,
            tokenSymbol: 'XRP',
            fee: amountInXRP,
        }), (err) => {
            if (err) {
                console.error('Database error during insert XRP transfer:', err.message);
            }
        });
    }
}

async function startMonitoring() {
    const xrpLimit = await fetchXrpLimit();
    await forEachMonitoredAddress(
        { network: 'XRP', checker: 'xrp', delayMs: 1500, concurrency: 2 },
        async (address, entry) => {
            await getXRPTransactions(address, entry?.label || address, xrpLimit);
        },
    );
}

/** Monitor all network=XRP addresses from DB (replaces hardcoded per-wallet init). */
export const initXrp = (gapMs = 20000) => {
    startMonitorLoop({
        name: 'XRP',
        run: startMonitoring,
        gapMs,
        initialDelayMs: 6000,
    });
};
