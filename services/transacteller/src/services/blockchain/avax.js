import axios from 'axios';
import { HUGE_TRANSFERS_TABLE, TRANSFER_LIMITS_TABLE } from '../../config/tables.js';
import {db} from '../../config/database.js' ;
import { getMonitoringAddresses } from '../database/addressRepository.js';
import { evmCycleGapMs, forEachMonitoredAddress, startMonitorLoop } from '../monitoring/monitorRunner.js';
import { encryptHash, encryptTxParty, encryptContract, encryptHugeTransferRow } from '../../utils/transactionCrypto.js';
import { getEtherscanTxList } from './etherscanTxList.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const limitsPath = path.join(__dirname, '..', '..', '..', 'limits.json');
//const tokenTransferLimits = JSON.parse(fs.readFileSync(limitsPath, 'utf8'));            
const avaxapiKey = process.env.AVAX_API_KEY_COIN || '';
const avaxapiUrl = 'https://api.etherscan.io/v2/api';

// Function to get ETH addresses from database
async function getavaxAddresses() {
    return getMonitoringAddresses('AVAX');
}

// Function to add delay between requests
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

// Fetch ETH limit from ${TRANSFER_LIMITS_TABLE} table
async function fetchavaxLimit() {
    return new Promise((resolve, reject) => {
        db.query(`SELECT limit_value FROM ${TRANSFER_LIMITS_TABLE} WHERE symbol = ?`, ['AVAX'], (err, results) => {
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
async function processAddressesWithDelay(avaxLimit) {
    await forEachMonitoredAddress(
        { network: 'AVAX', checker: 'avax-coin', delayMs: 3000 },
        async (address) => {
            await GetAvaxTransactions(address, avaxLimit);
        },
    );
}

// Function to start monitoring
async function startMonitoring() {
    console.log('[AVAX Coin] Starting monitoring cycle...');
    const avaxLimit = await fetchavaxLimit();
    await processAddressesWithDelay(avaxLimit);
    console.log('[AVAX Coin] Monitoring cycle completed');
}

async function GetAvaxTransactions(address, avaxLimit) {
    const params = {
        chainid : 43114 ,
        module: 'account',
        action: 'txlist',
        address: address,  
        page: 1,
        offset: 20,
        startblock: 0,
        endblock: 99999799,
        sort: 'desc',
        apikey: avaxapiKey
    };

    try {
        const response = await axios.get(avaxapiUrl, { params });
        const transactions = getEtherscanTxList(response.data, { label: 'AVAX Coin' });
        for (const transaction of transactions) {
            saveTransaction(transaction, address, avaxLimit);
        }
    } catch (error) {
        console.error('[avax Coin] Error:', error.message);
        throw error;
    }
}
//GetAvaxTransactions('0xD0D8D4296df092a01cE1A2FaDf8403b34f9680F9')
function saveTransaction(transaction, currentAddress, avaxLimit){
    const realValue = transaction.value / Math.pow(10, 18);
    const fee = transaction.gasPrice * transaction.gasUsed;
    const fee_in_network = fee / Math.pow(10, 18);
    const tokenSymbol = 'AVAX';
    const contract_type = 'none'; 
    const network = 'AVAX';

    if(transaction.to.toLowerCase() === currentAddress.toLowerCase()){
        // console.log('[avax Coin] Transaction is income to the address:', transaction.to);
        return;
    }

    if(realValue > avaxLimit){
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
        }), (err) => {
            if (err) {
                console.error('[avax Coin] hugetransfers insert error:', err.message);
            }
        });
    } else if(realValue > 0.00001 && realValue < 0.99){
        const sqlOriginalTable = `
        INSERT IGNORE INTO avax (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type ,fee, network)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `;

        db.query(sqlOriginalTable, [
            encryptHash(transaction.hash),
            realValue,
            encryptTxParty(transaction.from, network),
            encryptTxParty(transaction.to, network),
            tokenSymbol,
            encryptContract(contract_type),
            fee_in_network,
            network
        ], (err) => {
            if (err) {
                console.error('[avax Coin] Database error during insert into avax:', err.message);
            }
        });
    }
}

export const initavaxCoinTX = (gapMs = evmCycleGapMs('AVAX', 30000)) => {
    startMonitorLoop({
        name: 'AVAX-COIN',
        run: startMonitoring,
        gapMs,
        initialDelayMs: 13000,
    });
};
//startMonitoring();