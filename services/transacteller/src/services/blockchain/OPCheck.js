import axios from "axios";
import { HUGE_TRANSFERS_TABLE, TRANSFER_LIMITS_TABLE } from '../../config/tables.js';
import { db } from '../../config/database.js';
import { getMonitoringAddresses } from '../database/addressRepository.js';
import { evmCycleGapMs, forEachMonitoredAddress, startMonitorLoop } from '../monitoring/monitorRunner.js';
import { encryptHash, encryptTxParty, encryptContract, encryptedHashParam, encryptHugeTransferRow } from '../../utils/transactionCrypto.js';
import { getEtherscanTxList } from './etherscanTxList.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const limitsPath = path.join(__dirname, '..', '..', '..', 'limits.json');
const tokenTransferLimits = JSON.parse(fs.readFileSync(limitsPath, 'utf8'));    

const OpApiKey = process.env.OP_API_KEY || '';
const OpApiUrl = 'https://api.etherscan.io/v2/api';

// Define whitelist of contract addresses in lowercase
const whitelistedContracts = [
    '0x4200000000000000000000000000000000000042' ,
    '0x94b008aA00579c1307B0EF2c499aD98a8ce58e58'
].map(address => address.toLowerCase());

// Function to get OP addresses from database
async function getOpAddresses() {
    return getMonitoringAddresses('OP');
}

// Function to add delay between requests
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

// Fetch token transfer limits from ${TRANSFER_LIMITS_TABLE} table
async function fetchTokenTransferLimits() {
    return new Promise((resolve, reject) => {
        db.query(`SELECT symbol, limit_value FROM ${TRANSFER_LIMITS_TABLE}`, (err, results) => {
            if (err) {
                reject(err);
            } else {
                const limits = {};
                results.forEach(row => {
                    limits[row.symbol] = row.limit_value;
                });
                resolve(limits);
            }
        });
    });
}

async function getOpTransaction(address, tokenTransferLimits) {
    const params = {
        chainid: 10,
        module: 'account',
        action: 'tokentx',
        address: address,  
        page: 1,
        offset: 10,
        startblock: 0,
        endblock: 999997999999,
        sort: 'desc',
        apikey: OpApiKey
    }
    try {
        const response = await axios.get(OpApiUrl, { params });
        const transactions = getEtherscanTxList(response.data, { label: 'OP' });
        for (const transaction of transactions) {
            saveTransaction(transaction, tokenTransferLimits);
        }
    } catch (error) {
        console.error('[OP] Error:', error.message);
        throw error;
    }
}

function saveTransaction(transaction, tokenTransferLimits) {
    const realAmount = transaction.value / Math.pow(10, transaction.tokenDecimal);
    const fee = transaction.gasPrice * transaction.gasUsed;
    const fee_in_network = fee / Math.pow(10, 18);
    const transferLimit = tokenTransferLimits[transaction.tokenSymbol] || 0.0000000001;
    const network = 'OP';

    // Skip if contract is not in whitelist
    if (!whitelistedContracts.includes(transaction.contractAddress.toLowerCase())) {
        // console.log(`[OP] Skipping transaction with non-whitelisted contract: ${transaction.contractAddress}`);
        return;
    }

    if (realAmount > transferLimit) {
        const hugesql = `
        INSERT INTO ${HUGE_TRANSFERS_TABLE}(hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `;
        db.query(hugesql, encryptHugeTransferRow({
            hash: transaction.hash,
            from: transaction.from.toLowerCase(),
            to: transaction.to.toLowerCase(),
            network,
            contract_type: transaction.contractAddress,
            amount: realAmount,
            tokenSymbol: transaction.tokenSymbol,
            fee: fee_in_network,
        }), (err, result) => {
            if (err) {
                console.error('[OP] Database error during insert OP transaction into hugetransfers:', err.message);
                return;
            }
            // console.log('[OP] Token Transaction saved in hugetransfers with ID:', result.insertId);
        });
    } else {
        const normalSql = `
        INSERT INTO optransfers(hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        `;
        db.query(normalSql, [
            encryptHash(transaction.hash),
            realAmount,
            encryptTxParty(transaction.from.toLowerCase(), network),
            encryptTxParty(transaction.to.toLowerCase(), network),
            transaction.tokenSymbol,
            encryptContract(transaction.contractAddress),
            fee_in_network
        ], (err, result) => {
            if (err) {
                console.error('[OP] Database error during insert into optransfers:', err.message);
                return;
            }
            // console.log('[OP] Transaction saved in optransfers with ID:', result.insertId);
        });
    }
}

// Function to process addresses with delay
async function processAddressesWithDelay(tokenTransferLimits) {
    await forEachMonitoredAddress(
        { network: 'OP', checker: 'op-token', delayMs: 3000 },
        async (address) => {
            await getOpTransaction(address, tokenTransferLimits);
        },
    );
}

// Function to start monitoring
async function startMonitoring() {
    console.log('[OP] Starting token monitoring cycle...');
    const tokenTransferLimits = await fetchTokenTransferLimits();
    await processAddressesWithDelay(tokenTransferLimits);
    console.log('[OP] Token monitoring cycle completed');
}

export const initOp = (gapMs = evmCycleGapMs('OP', 25000)) => {
    startMonitorLoop({
        name: 'OP-TOKEN',
        run: startMonitoring,
        gapMs,
        initialDelayMs: 11000,
    });
};
//startMonitoring();