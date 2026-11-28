import axios from 'axios';
import { HUGE_TRANSFERS_TABLE, TRANSFER_LIMITS_TABLE } from '../../config/tables.js';
import {db} from '../../config/database.js';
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

const apiKey = process.env.POLYGON_API_KEY_CHECK || '';
const apiUrl = 'https://api.etherscan.io/v2/api';

// Define whitelist of contract addresses in lowercase
const whitelistedContracts = [
    '0xc2132d05d31c914a87c6611c10748aeb04b58e8f', // USDT
    '0x229b1b6c23ff8953d663c4cbb519717e323a0a84', // BLOK
    '0x430ef9263e76dae63c84292c3409d61c598e9682'  // COTI
];

// Function to get POL addresses from database
async function getPolAddresses() {
    return getMonitoringAddresses('POL');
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
        { network: 'POL', checker: 'pol-token', delayMs: 3000 },
        async (address) => {
            await getPolTransaction(address, tokenTransferLimits);
        },
    );
}

// Function to start monitoring
async function startMonitoring() {
    console.log('[POL] Starting monitoring cycle...');
    const tokenTransferLimits = await fetchTokenTransferLimits();
    await processAddressesWithDelay(tokenTransferLimits);
    console.log('[POL] Monitoring cycle completed');
}

async function getPolTransaction(address, tokenTransferLimits) {
    const params = {
        chainid: 137,
        module: 'account',
        action: 'tokentx',
        address: address,
        page: 1,
        offset: 44,
        startblock: 0,
        endblock: 99999999,
        sort: 'desc',
        apikey: apiKey
    }
    try {
        const response = await axios.get(apiUrl, { params });
        const transactions = getEtherscanTxList(response.data, { label: 'POL tokens' });
        for (const transaction of transactions) {
            saveTransaction(transaction, address, tokenTransferLimits);
        }
    } catch (error) {
        console.error('[POL] Error:', error.message);
        throw error;
    }
}

function saveTransaction(transaction, currentAddress, tokenTransferLimits) {
    const realAmount = transaction.value / Math.pow(10, transaction.tokenDecimal);
    const fee = transaction.gasPrice * transaction.gasUsed;
    const fee_in_network = fee / Math.pow(10, 18);

    // Skip if transaction is incoming to monitored address
    if (transaction.to.toLowerCase() === currentAddress.toLowerCase()) {
        // console.log('[POL] Transaction is income to the address:', transaction.to);
        return;
    }

    // Skip if transaction is self-transfer
    if (transaction.to.toLowerCase() === transaction.from.toLowerCase()) {
        // console.log('[POL] Transaction is self-transfer:', transaction.to);
        return;
    }

    // Skip if contract is not in whitelist
    if (!whitelistedContracts.includes(transaction.contractAddress.toLowerCase())) {
        // console.log(`[POL] Skipping transaction with non-whitelisted contract: ${transaction.contractAddress}`);
        return;
    }

    const transferLimit = tokenTransferLimits[transaction.tokenSymbol] || 0.0000000001;
    if (realAmount > transferLimit) {
        const hugesql = `
            INSERT INTO ${HUGE_TRANSFERS_TABLE} (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `;
        const network = 'POL';
        const fromLabel = transaction.from.toLowerCase();
        const toLabel = transaction.to.toLowerCase();
        
        db.query(hugesql, encryptHugeTransferRow({
            hash: transaction.hash,
            from: fromLabel,
            to: toLabel,
            network,
            contract_type: transaction.contractAddress,
            amount: realAmount,
            tokenSymbol: transaction.tokenSymbol,
            fee: fee_in_network,
        }), (err, result) => {
            if (err) {
                console.error('[POL] Database error during insert transaction into hugetransfers:', err.message);
                return;
            }
            // console.log('[POL] Transaction saved in hugetransfers with ID:', result.insertId);
        });
    } else {
        const sqlOriginalTable = `
            INSERT INTO matictransfers (hash, \`from\`, \`to\`, amount, contract_type, tokenSymbol, fee)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `;

        db.query(sqlOriginalTable, [
            encryptHash(transaction.hash),
            encryptTxParty(transaction.from.toLowerCase(), 'POL'),
            encryptTxParty(transaction.to.toLowerCase(), 'POL'),
            realAmount,
            encryptContract(transaction.contractAddress),
            transaction.tokenSymbol,
            fee_in_network
        ], (err, result) => {
            if (err) {
                console.error('[POL] Database error during insert into matictransfers:', err.message);
                return;
            }
            // console.log('[POL] Transaction saved in poltransfers with ID:', result.insertId);
        });
    }
}

export const initmatic = (gapMs = evmCycleGapMs('POL', 25000)) => {
    startMonitorLoop({
        name: 'POL-TOKEN',
        run: startMonitoring,
        gapMs,
        initialDelayMs: 9000,
    });
};

//startMonitoring();