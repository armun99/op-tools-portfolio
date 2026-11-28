import { HUGE_TRANSFERS_TABLE, TRANSFER_LIMITS_TABLE } from '../../config/tables.js';
import { db } from '../../config/database.js';
import { getMonitoringAddresses } from '../database/addressRepository.js';
import { forEachMonitoredAddress, startMonitorLoop } from '../monitoring/monitorRunner.js';
import { encryptHash, encryptTxParty, encryptContract, encryptHugeTransferRow } from '../../utils/transactionCrypto.js';
import { fetchTrc20Transfers } from './tronscanClient.js';

const BTT_TRC20 = 'TAFjULxiVgT4qWk6UZwjqwZXTSaGaqnVp4';
const ADDRESS_DELAY_MS = parseInt(process.env.TRON_ADDRESS_DELAY_MS || '0', 10);
const CYCLE_GAP_MS = parseInt(process.env.BTT_CYCLE_GAP_MS || '45000', 10);

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getTrxAddresses() {
    return getMonitoringAddresses('TRX');
}

async function processAddressesWithDelay(limits) {
    await forEachMonitoredAddress(
        {
            network: 'TRX',
            checker: 'btt',
            delayMs: ADDRESS_DELAY_MS,
            concurrency: parseInt(process.env.TRON_ADDRESS_CONCURRENCY || '2', 10),
            rotate: true,
        },
        async (address) => {
            await getBttTransactions(address, BTT_TRC20, limits);
        },
    );
}

async function startMonitoring() {
    try {
        const addresses = await getTrxAddresses();
        if (addresses.length === 0) return;

        const limits = await fetchTokenTransferLimits();
        await processAddressesWithDelay(limits);
    } catch (error) {
        console.error('[BTT] Error in monitoring cycle:', error.message);
    }
}

async function fetchTokenTransferLimits() {
    return new Promise((resolve, reject) => {
        db.query(`SELECT symbol, limit_value FROM ${TRANSFER_LIMITS_TABLE}`, (err, results) => {
            if (err) reject(err);
            else {
                const limits = {};
                results.forEach((row) => {
                    limits[row.symbol] = row.limit_value;
                });
                resolve(limits);
            }
        });
    });
}

async function getBttTransactions(address, trc20Id, tokenTransferLimits) {
    const data = await fetchTrc20Transfers(address, trc20Id);
    const transactions = data?.data || [];

    for (const transaction of transactions) {
        saveBttTransaction(transaction, address, tokenTransferLimits);
    }
}

function saveBttTransaction(transaction, currentAddress, tokenTransferLimits) {
    if (transaction.to.toLowerCase() === currentAddress.toLowerCase()) {
        return;
    }
    const usdtLimit = tokenTransferLimits.USDT * 1000000;

    if (transaction.amount > usdtLimit) {
        const normalAmount = transaction.amount / Math.pow(10, 21);
        db.query(
            `INSERT INTO ${HUGE_TRANSFERS_TABLE} (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type , fee, network)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            encryptHugeTransferRow({
                hash: transaction.hash,
                from: transaction.from.toLowerCase(),
                to: transaction.to.toLowerCase(),
                network: 'TRON',
                contract_type: transaction.id,
                amount: normalAmount,
                tokenSymbol: 'BTT',
                fee: 1111,
            }),
            (err) => {
                if (err) console.error('[BTT] Database error during insert:', err.message);
            }
        );
    } else {
        const normalAmount = transaction.amount / 1000000;
        db.query(
            `INSERT INTO usdttransactions (hash, \`from\`, \`to\`, amount, contract_id) VALUES (?, ?, ?, ?, ?)`,
            [
                encryptHash(transaction.hash),
                encryptTxParty(transaction.from, 'TRON'),
                encryptTxParty(transaction.to || '', 'TRON'),
                normalAmount,
                encryptContract(transaction.id),
            ],
            (err) => {
                if (err) console.error('[BTT] Database error during insert:', err.message);
            }
        );
    }
}

export const initBttTX = (cycleGapMs = CYCLE_GAP_MS) => {
    startMonitorLoop({
        name: 'BTT',
        run: startMonitoring,
        gapMs: cycleGapMs,
        initialDelayMs: 20000,
    });
};
