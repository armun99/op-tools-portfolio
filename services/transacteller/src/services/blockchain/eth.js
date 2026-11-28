import axios from 'axios';
import { HUGE_TRANSFERS_TABLE, TRANSFER_LIMITS_TABLE } from '../../config/tables.js';
import {db} from '../../config/database.js' ;
import { getMonitoringAddresses } from '../database/addressRepository.js';
import { encryptHash, encryptTxParty, encryptContract, encryptHugeTransferRow } from '../../utils/transactionCrypto.js';
import { logInsertError } from '../../utils/dbInsert.js';
import { evmCycleGapMs, forEachMonitoredAddress, startMonitorLoop } from '../monitoring/monitorRunner.js';
import { getEtherscanTxList } from './etherscanTxList.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const limitsPath = path.join(__dirname, '..', '..', '..', 'limits.json');
const tokenTransferLimits = JSON.parse(fs.readFileSync(limitsPath, 'utf8'));            
const ETHapiKey = process.env.ETH_API_KEY || '';
const ETHapiUrl = 'https://api.etherscan.io/v2/api';

// Function to get ETH addresses from database
async function getEthAddresses() {
    return getMonitoringAddresses('ETH');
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

// Function to process addresses with delay
async function processAddressesWithDelay(ethLimit) {
    await forEachMonitoredAddress(
        { network: 'ETH', checker: 'eth-coin', delayMs: 3000 },
        async (address) => {
            await GetEthTransactions(address, ethLimit);
        },
    );
}

// Function to start monitoring
async function startMonitoring() {
    console.log('[ETH Coin] Starting monitoring cycle...');
    const ethLimit = await fetchEthLimit();
    await processAddressesWithDelay(ethLimit);
    console.log('[ETH Coin] Monitoring cycle completed');
}

async function GetEthTransactions(address, ethLimit) {
    const params = {
        chainid : 1 ,
        module: 'account',
        action: 'txlist',
        address: address,  
        page: 1,
        offset: 20,
        startblock: 0,
        endblock: 99999799,
        sort: 'desc',
        apikey: ETHapiKey
    };

    try {
        const response = await axios.get(ETHapiUrl, { params });
        const transactions = getEtherscanTxList(response.data, { label: 'ETH Coin' });
        for (const transaction of transactions) {
            saveTransaction(transaction, address, ethLimit);
        }
    } catch (error) {
        console.error('[ETH Coin] Error:', error.message);
        throw error;
    }
}

function saveTransaction(transaction, currentAddress, ethLimit){
    const realValue = transaction.value / Math.pow(10, 18);
    const fee = transaction.gasPrice * transaction.gasUsed;
    const fee_in_network = fee / Math.pow(10, 18);
    const tokenSymbol = 'ETH';
    const contract_type = 'none'; 
    const network = 'ERC20';

    if(transaction.to.toLowerCase() === currentAddress.toLowerCase()){
        // console.log('[ETH Coin] Transaction is income to the address:', transaction.to);
        return;
    }

    if(realValue > ethLimit){
        const sql = `
        INSERT IGNORE INTO ${HUGE_TRANSFERS_TABLE} (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type ,fee, network)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `;
        db.query(sql, encryptHugeTransferRow({
            hash: transaction.hash,
            from: transaction.from,
            to: transaction.to,
            network,
            contract_type,
            amount: realValue,
            tokenSymbol,
            fee: fee_in_network,
        }), (err, result) => {
            if (err) {
                return;
            }
            // console.log('[ETH Coin] Transaction saved in hugetransfers with ID:', result.insertId);
        });
    } else if(realValue > 0.00001 && realValue < 0.99){
        const sqlOriginalTable = `
            INSERT IGNORE INTO ethtransactions (hash, fromAddress, toAddress, value, contractAddress, tokenSymbol, tokenDecimal, gas, gasPrice, gasUsed, fee)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;

        db.query(sqlOriginalTable, [
            encryptHash(transaction.hash),
            encryptTxParty(transaction.from.toLowerCase(), network),
            encryptTxParty(transaction.to.toLowerCase(), network),
            realValue,
            encryptContract(transaction.contractAddress),
            tokenSymbol,
            transaction.tokenDecimal,
            transaction.gas,
            transaction.gasPrice,
            transaction.gasUsed,
            fee_in_network
        ], (err, result) => {
            if (err) {
                logInsertError(err, '[ETH Coin] Database error during insert into ethtransactions:');
                return;
            }
            // console.log('[ETH Coin] Transaction saved in ethtransactions with ID:', result.insertId);
        });
    }
}

export const initEthCoinTX = (gapMs = evmCycleGapMs('ETH', 25000)) => {
    startMonitorLoop({
        name: 'ETH-COIN',
        run: startMonitoring,
        gapMs,
        initialDelayMs: 6000,
    });
};
