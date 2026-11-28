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

async function getPolAddresses() {
    return getMonitoringAddresses('POL');
}

// Function to add delay between requests
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

// Fetch MATIC limit from ${TRANSFER_LIMITS_TABLE} table
async function fetchMaticLimit() {
    return new Promise((resolve, reject) => {
        db.query(`SELECT limit_value FROM ${TRANSFER_LIMITS_TABLE} WHERE symbol = ?`, ['POL'], (err, results) => {
            if (err) {
                reject(err);
            } else if (results.length === 0) {
                resolve(2000); // fallback default
            } else {
                resolve(results[0].limit_value);
            }
        });
    });
}

// Function to process addresses with delay
async function processAddressesWithDelay(maticLimit) {
    await forEachMonitoredAddress(
        { network: 'POL', checker: 'pol-coin', delayMs: 3000 },
        async (address) => {
            await fetchTransactions(address, maticLimit);
        },
    );
}

// Function to start monitoring
async function startMonitoring() {
    console.log('[POL] Starting monitoring cycle...');
    const maticLimit = await fetchMaticLimit();
    await processAddressesWithDelay(maticLimit);
    console.log('[POL] Monitoring cycle completed');
}

async function fetchTransactions(address, maticLimit) {
    const params = {
        chainid: 137,
        module: "account",
        action: "txlist",
        address: address,
        startblock: 0,
        endblock: 99999999,
        page: 1,
        offset: 10,
        sort: "desc",
        apikey: process.env.POLYGON_API_KEY || ""
    };
    
    const url = "https://api.etherscan.io/v2/api";
    
    try {
        const response = await axios.get(url, { params });
        const data = getEtherscanTxList(response.data, { label: 'POL' });
        for (const element of data) {
            saveTransaction(element, address, maticLimit);
        }
    } catch (error) {
        console.error("[POL] Error fetching data:", error.message);
        throw error;
    }
}

function saveTransaction(transaction, currentAddress, maticLimit) {
    const realValue = transaction.value / Math.pow(10, 18);
    const fee = transaction.gasPrice * transaction.gasUsed;
    const fee_in_network = fee / Math.pow(10, 18);
    const tokenSymbol = 'POL';
    const contract_type = 'none'; 
    const network = 'POL';

    // Skip if transaction is incoming to monitored address
    if (transaction.to.toLowerCase() === currentAddress.toLowerCase()) {
        console.log('[POL] Transaction is income to the address:', transaction.to);
        return;
    }

    // Skip if transaction is self-transfer
    if (transaction.to.toLowerCase() === transaction.from.toLowerCase()) {
        console.log('[POL] Transaction is self-transfer:', transaction.to);
        return;
    }

    if (realValue > maticLimit) {
        const sql = `
        INSERT INTO ${HUGE_TRANSFERS_TABLE} (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type ,fee, network)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `;
        db.query(sql, encryptHugeTransferRow({
            hash: transaction.hash,
            from: transaction.from.toLowerCase(),
            to: transaction.to.toLowerCase(),
            network,
            contract_type,
            amount: realValue,
            tokenSymbol,
            fee: fee_in_network,
        }), (err, result) => {
            if (err) {
                console.error('[POL] Database error during insert POL transaction into hugetransfers:', err.message);
                return;
            }
            console.log('[POL] POL coin Transaction saved in hugetransfers with ID:', result.insertId);
        });
    } else {
        const normalsql = `
        INSERT INTO matic (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type ,fee, network)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
        db.query(normalsql, [
            encryptHash(transaction.hash),
            realValue,
            encryptTxParty(transaction.from.toLowerCase(), network),
            encryptTxParty(transaction.to.toLowerCase(), network),
            tokenSymbol,
            encryptContract(contract_type),
            fee_in_network,
            network
        ], (err, result) => {
            if (err) {
                console.error('[POL] Database error during insert POL transaction into matic:', err.message);
                return;
            }
            console.log('[POL] POL coin Transaction saved in POL with ID:', result.insertId);
        });
    }
}

export const initPOL = (gapMs = evmCycleGapMs('POL', 25000)) => {
    startMonitorLoop({
        name: 'POL-COIN',
        run: startMonitoring,
        gapMs,
        initialDelayMs: 8000,
    });
};
//startMonitoring();