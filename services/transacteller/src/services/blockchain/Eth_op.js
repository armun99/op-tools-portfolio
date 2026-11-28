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
const OpApiKey = process.env.OP_API_KEY_ETH || '';
const OpApiUrl = 'https://api.etherscan.io/v2/api';

// Function to get OP addresses from database
async function getOpAddresses() {
    return getMonitoringAddresses('OP');
}

// Function to add delay between requests
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

// Fetch ETH limit from ${TRANSFER_LIMITS_TABLE} table
async function fetchEthLimit() {
    return new Promise((resolve, reject) => {
        db.query(`SELECT limit_value FROM ${TRANSFER_LIMITS_TABLE} WHERE symbol = ?`, ['ETH'], (err, results) => {
            if (err) {
                reject(err);
            } else if (results.length === 0) {
                resolve(0.89); // fallback default
            } else {
                resolve(results[0].limit_value);
            }
        });
    });
}

async function getethTransaction(address, ethLimit) {
    const params = {
        chainid: 10,
        module: 'account',
        action: 'txlist',
        address: address,  
        page: 1,
        offset: 15,
        startblock: 0,
        endblock: 999997999999,
        sort: 'desc',
        apikey: OpApiKey
    }
    try {
        const response = await axios.get(OpApiUrl, { params });
        const transactions = getEtherscanTxList(response.data, { label: 'OP ETH' });
        for (const transaction of transactions) {
            saveTransaction(transaction, ethLimit);
        }
    } catch (error) {
        console.error('[OP] Error:', error.message);
        throw error;
    }
}

function saveTransaction(transaction, ethLimit){
    const realValue = transaction.value / Math.pow(10, 18);
    const fee = transaction.gasPrice * transaction.gasUsed;
    const fee_in_network = fee / Math.pow(10, 18);
    const tokenSymbol = 'ETH';
    const contract_type = 'none';
    const network = 'OP';
    
    if(realValue > ethLimit){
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
                console.error('[OP] Database error during insert ETH transaction into hugetransfers:', err.message);
                return;
            }
            // console.log('[OP] ETH coin Transaction saved in hugetransfers with ID:', result.insertId);
        });
    } else {
        const normalsql = `
        INSERT INTO Eth_op (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type ,fee, network)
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
                console.error('[OP] Database error during insert ETH transaction into Eth_op:', err.message);
                return;
            }
            // console.log('[OP] ETH coin Transaction saved in ETH with ID:', result.insertId);
        });
    }
}

// Function to process addresses with delay
async function processAddressesWithDelay(ethLimit) {
    await forEachMonitoredAddress(
        { network: 'OP', checker: 'op-eth-coin', delayMs: 3000 },
        async (address) => {
            await getethTransaction(address, ethLimit);
        },
    );
}

// Function to start monitoring
async function startMonitoring() {
    console.log('[OP] Starting ETH monitoring cycle...');
    const ethLimit = await fetchEthLimit();
    await processAddressesWithDelay(ethLimit);
    console.log('[OP] ETH monitoring cycle completed');
}

export const initEthCoin_op_TX = (gapMs = evmCycleGapMs('OP', 25000)) => {
    startMonitorLoop({
        name: 'OP-ETH',
        run: startMonitoring,
        gapMs,
        initialDelayMs: 10000,
    });
};

//startMonitoring();
