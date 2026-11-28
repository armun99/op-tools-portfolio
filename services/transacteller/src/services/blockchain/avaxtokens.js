import axios from 'axios';
import { HUGE_TRANSFERS_TABLE, TRANSFER_LIMITS_TABLE } from '../../config/tables.js';
import { db } from '../../config/database.js';
import { getMonitoringAddresses } from '../database/addressRepository.js';
import { evmCycleGapMs, forEachMonitoredAddress, startMonitorLoop } from '../monitoring/monitorRunner.js';
import { encryptHash, encryptTxParty, encryptContract, encryptedHashParam, encryptHugeTransferRow } from '../../utils/transactionCrypto.js';
import { getEtherscanTxList } from './etherscanTxList.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// Replace with your actual API key
const avaxapiKey = process.env.AVAX_API_KEY_TOKENS || '';
const avaxapiUrl = 'https://api.etherscan.io/v2/api';

// Get the directory path in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Read token transfer limits from limits.json
const limitsPath = path.join(__dirname, '..', '..', '..', 'limits.json');
const tokenTransferLimits = JSON.parse(fs.readFileSync(limitsPath, 'utf8'));

// Define your whitelist of contract addresses in lowercase
const whitelistedContracts = [
    '0x9702230a8ea53601f5cd2dc00fdbc13d4df4a8c7',
    '0x420fca0121dc28039145009570975747295f2329',
    '0x6e84a6216eA6dACC71eE8E6b0a5B7322EEbC0fDd',
    '0x8729438EB15e2C8B576fCc6AeCdA6A148776C0F5',
    '0x714f020c54cc9d104b6f4f6998c63ce2a31d1888'
];

// Function to get ETH addresses from database
async function getavaxAddresses() {
    return getMonitoringAddresses('AVAX');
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

// Function to process addresses with delay
async function processAddressesWithDelay(tokenTransferLimits) {
    await forEachMonitoredAddress(
        { network: 'AVAX', checker: 'avax-token', delayMs: 3000 },
        async (address) => {
            await GetavaxTransactions(address, tokenTransferLimits);
        },
    );
}

// Function to start monitoring
async function startMonitoring() {
    console.log('[avax tokens] Starting monitoring cycle...');
    const tokenTransferLimits = await fetchTokenTransferLimits();
    await processAddressesWithDelay(tokenTransferLimits);
    console.log('[avax tokens] Monitoring cycle completed');
}

// Function to fetch transactions
async function GetavaxTransactions(address, tokenTransferLimits) {
    const params = {
        chainid: 43114,
        module: 'account',
        action: 'tokentx',
        address: address,
        page: 1,
        offset: 25,
        startblock: 0,
        endblock: 99999799,
        sort: 'desc',
        apikey: avaxapiKey
    };

    try {
        const response = await axios.get(avaxapiUrl, { params });
        const transactions = getEtherscanTxList(response.data, { label: 'AVAX tokens' });
        for (const transaction of transactions) {
            saveTransaction(transaction, address, tokenTransferLimits);
        }
    } catch (error) {
        console.error(`❌ [avax tokens] Error fetching transactions for address ${address}:`, error.message);
        if (error.response) {
            console.error(`   Response status: ${error.response.status}`);
            console.error(`   Response data:`, JSON.stringify(error.response.data).substring(0, 300));
        } else if (error.request) {
            console.error(`   No response received from API. Network error or timeout.`);
            console.error(`   Request URL: ${avaxapiUrl}`);
        } else {
            console.error(`   Error details:`, error);
        }
        throw error;
    }
}

function saveTransaction(transaction, currentAddress, tokenTransferLimits) {
    const valueInHumanReadableFormat = (transaction.value / Math.pow(10, transaction.tokenDecimal)).toFixed(3);
    const fee = transaction.gasPrice * transaction.gasUsed;
    const fee_in_network = fee / Math.pow(10, 18);

    // Check if the transaction`s contract address is in the whitelist
    if (!whitelistedContracts.includes(transaction.contractAddress.toLowerCase())) {
        // console.log(`Transaction with non-whitelisted contract detected: ${transaction.contractAddress}`);
        return; // Skip this transaction
    }

    // Check if the transaction is an output from the monitored address
    if (transaction.from.toLowerCase() !== currentAddress.toLowerCase()) {
        // console.log(`Skipping input transaction from address: ${transaction.from}`);
        return; // Skip input transactions
    }
    const symbol = transaction.tokenSymbol;
    const realsymbol = symbol.toUpperCase();

    // Get the transfer limit from the ${TRANSFER_LIMITS_TABLE} table
    const transferLimit = tokenTransferLimits[realsymbol] || 0.0000000001;

    // Check if the transaction value exceeds the defined limit
    if (transferLimit && valueInHumanReadableFormat > transferLimit) {
        // If the value exceeds the limit, insert into 'hugetransfers'
        const sqlHugeAmount = `
            INSERT IGNORE INTO ${HUGE_TRANSFERS_TABLE} (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `;
        const network = 'AVAX';
        const tokensymbol1 =  transaction.tokenSymbol;
        const realtokensymbol = tokensymbol1.toUpperCase();

        db.query(sqlHugeAmount, encryptHugeTransferRow({
            hash: transaction.hash,
            from: transaction.from.toLowerCase(),
            to: transaction.to.toLowerCase(),
            network,
            contract_type: transaction.contractAddress,
            amount: valueInHumanReadableFormat,
            tokenSymbol: realtokensymbol,
            fee: fee_in_network,
        }), (err) => {
            if (err) {
                console.error('Database error during insert into hugetransfers from avax network:', err.message);
            }
        });

    } else {
        const sqlOriginalTable = `
         INSERT IGNORE INTO avax (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type ,fee, network)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `;
        const network = 'AVAX';
        db.query(sqlOriginalTable, [
            encryptHash(transaction.hash),
            valueInHumanReadableFormat,
            encryptTxParty(transaction.from.toLowerCase(), network),
            encryptTxParty(transaction.to.toLowerCase(), network),
            transaction.tokenSymbol,
            encryptContract(transaction.contractAddress),
            fee_in_network,
            network
        ], (err) => {
            if (err) {
                console.error('[avax token] Database error during insert into avax:', err.message);
            }
        });
    }
}

export const initAvaxTokensTX = (gapMs = evmCycleGapMs('AVAX', 30000)) => {
    startMonitorLoop({
        name: 'AVAX-TOKEN',
        run: startMonitoring,
        gapMs,
        initialDelayMs: 14000,
    });
};
//startMonitoring();