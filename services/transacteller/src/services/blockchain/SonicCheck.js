import axios from 'axios';
import { HUGE_TRANSFERS_TABLE, TRANSFER_LIMITS_TABLE } from '../../config/tables.js';
import { db } from '../../config/database.js';
import { evmCycleGapMs, forEachMonitoredAddress, startMonitorLoop } from '../monitoring/monitorRunner.js';
import {
    encryptHash,
    encryptTxParty,
    encryptContract,
    encryptHugeTransferRow,
} from '../../utils/transactionCrypto.js';
import { getEtherscanTxList } from './etherscanTxList.js';

/** Sonic Mainnet — https://api.etherscan.io/v2/chainlist */
const SONIC_CHAIN_ID = 146;
const SONIC_API_URL = 'https://api.etherscan.io/v2/api';
const SONIC_API_KEY =
    process.env.SONIC_API_KEY ||
    process.env.FTM_API_KEY ||
    '';

// Addresses use network=SONIC (rebranded from FTM). Low-value txs still go to ftmtransfers.
const DB_NETWORK = 'SONIC';
const DB_TRANSFERS_TABLE = 'ftmtransfers';

async function fetchSonicLimit() {
    return new Promise((resolve, reject) => {
        db.query(
            `SELECT limit_value FROM ${TRANSFER_LIMITS_TABLE}
             WHERE symbol IN ('FTM', 'SONIC', 'S')
             ORDER BY FIELD(symbol, 'FTM', 'SONIC', 'S')
             LIMIT 1`,
            (err, results) => {
                if (err) {
                    reject(err);
                } else if (!results || results.length === 0) {
                    resolve(800);
                } else {
                    resolve(results[0].limit_value);
                }
            },
        );
    });
}

async function processAddressesWithDelay(sonicLimit) {
    const handler = async (address) => {
        await getSonicTransactions(address, sonicLimit);
    };

    // Primary: wallets stored as SONIC
    await forEachMonitoredAddress(
        { network: DB_NETWORK, checker: 'sonic', delayMs: 5000 },
        handler,
    );

    // Legacy: any leftover FTM-labeled wallets (same chain) — health still checker=sonic
    await forEachMonitoredAddress(
        { network: 'FTM', checker: 'sonic', delayMs: 5000 },
        handler,
    );
}

async function startMonitoring() {
    console.log(`[SONIC] Starting monitoring cycle (chainid=${SONIC_CHAIN_ID})...`);
    const sonicLimit = await fetchSonicLimit();
    await processAddressesWithDelay(sonicLimit);
    console.log('[SONIC] Monitoring cycle completed');
}

async function getSonicTransactions(address, sonicLimit) {
    const params = {
        chainid: Number(SONIC_CHAIN_ID),
        module: 'account',
        action: 'txlist',
        address,
        page: 1,
        offset: 10,
        startblock: 0,
        endblock: 999997999999,
        sort: 'desc',
        apikey: SONIC_API_KEY,
    };

    if (params.chainid !== 146) {
        throw new Error(`[SONIC] Refusing to call Etherscan with bad chainid=${params.chainid}`);
    }

    try {
        const response = await axios.get(SONIC_API_URL, { params });
        const transactions = getEtherscanTxList(response.data, { label: 'SONIC' });
        for (const transaction of transactions) {
            saveTransaction(transaction, address, sonicLimit);
        }
    } catch (error) {
        console.error('[SONIC] Error:', error.message);
        throw error;
    }
}

function saveTransaction(transaction, currentAddress, sonicLimit) {
    const realAmount = transaction.value / Math.pow(10, 18);
    const fee = transaction.gasPrice * transaction.gasUsed;
    const fee_in_network = fee / Math.pow(10, 18);

    // Keep same values as before (already used in existing rows)
    const network = 'S';
    const tokenSymbol = 'SONIC';

    if (transaction.to.toLowerCase() === currentAddress.toLowerCase()) {
        return;
    }

    if (transaction.to.toLowerCase() === transaction.from.toLowerCase()) {
        return;
    }

    if (realAmount > sonicLimit) {
        const hugesql = `
        INSERT INTO ${HUGE_TRANSFERS_TABLE}(hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `;
        db.query(
            hugesql,
            encryptHugeTransferRow({
                hash: transaction.hash,
                from: transaction.from,
                to: transaction.to,
                network,
                contract_type: transaction.contractAddress,
                amount: realAmount,
                tokenSymbol,
                fee: fee_in_network,
            }),
            (err) => {
                if (err) {
                    console.error('[SONIC] hugetransfers insert error:', err.message);
                }
            },
        );
    } else {
        const sql = `
        INSERT INTO ${DB_TRANSFERS_TABLE}(hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `;
        db.query(
            sql,
            [
                encryptHash(transaction.hash),
                realAmount,
                encryptTxParty(transaction.from.toLowerCase(), network),
                encryptTxParty(transaction.to.toLowerCase(), network),
                tokenSymbol,
                encryptContract(transaction.contractAddress),
                fee_in_network,
                network,
            ],
            (err) => {
                if (err) {
                    console.error('[SONIC] ftmtransfers insert error:', err.message);
                }
            },
        );
    }
}

export const initSonicTX = (gapMs = evmCycleGapMs('SONIC', 25000)) => {
    startMonitorLoop({
        name: 'SONIC',
        run: startMonitoring,
        gapMs,
        initialDelayMs: 7000,
    });
};
