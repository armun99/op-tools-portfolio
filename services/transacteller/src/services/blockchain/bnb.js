import axios from 'axios';
import { HUGE_TRANSFERS_TABLE, TRANSFER_LIMITS_TABLE } from '../../config/tables.js';
import {db} from '../../config/database.js' ;
import { getMonitoringAddresses } from '../database/addressRepository.js';
import { evmCycleGapMs, forEachMonitoredAddress, startMonitorLoop } from '../monitoring/monitorRunner.js';
import { encryptHash, encryptTxParty, encryptContract, encryptedHashParam, encryptHugeTransferRow } from '../../utils/transactionCrypto.js';
import { logInsertError } from '../../utils/dbInsert.js';
import { getEtherscanTxList } from './etherscanTxList.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const BNBapiKey = process.env.BNB_API_KEY || '';
const BnbapiUrl = 'https://api.etherscan.io/v2/api';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Fetch BNB limit from ${TRANSFER_LIMITS_TABLE} table
async function fetchBnbLimit() {
    return new Promise((resolve, reject) => {
        db.query(`SELECT limit_value FROM ${TRANSFER_LIMITS_TABLE} WHERE symbol = ?`, ['BNB'], (err, results) => {
            if (err) {
                reject(err);
            } else if (results.length === 0) {
                resolve(1); // fallback default
            } else {
                resolve(results[0].limit_value);
            }
        });
    });
}

// Function to get BNB addresses from database
async function getBnbAddresses() {
    return getMonitoringAddresses('BNB');
}

// Function to process addresses with delay
async function processAddressesWithDelay(bnbLimit) {
    await forEachMonitoredAddress(
        { network: 'BNB', checker: 'bnb-coin', delayMs: 3000 },
        async (address) => {
            await GetBnbTransactions(address, bnbLimit);
        },
    );
}

// Main function to start monitoring
async function startMonitoring() {
    try {
        const addresses = await getBnbAddresses();
        const bnbLimit = await fetchBnbLimit();
        await processAddressesWithDelay(bnbLimit);
        // console.log('Processed addresses:', addresses);
    } catch (error) {
        console.error('Error in monitoring cycle:', error);
    }
}

async function GetBnbTransactions(address, bnbLimit) {
    const params = {
        chainid: 56,
        module: 'account',
        action: 'txlist',
        address: address,  
        page: 1,
        offset: 20,
        startblock: 0,
        endblock: 999999999,
        sort: 'desc',
        apikey: BNBapiKey
    };
    
    try {
        const response = await axios.get(BnbapiUrl, { params });
        const transactions = getEtherscanTxList(response.data, { label: 'BNB' });
        for (const transaction of transactions) {
            saveTransaction(transaction, address, bnbLimit);
        }
    } catch (error) {
        console.error('Error fetching transactions for address', address, ':', error.message);
        if (error.response) {
            console.error('Response status:', error.response.status);
            console.error('Response data:', error.response.data);
        }
        throw error;
    }
}

function saveTransaction(transaction, currentAddress, bnbLimit){
    const realValue= transaction.value / Math.pow(10, 18);
    const fee = transaction.gasPrice * transaction.gasUsed;
    const fee_in_network = fee / Math.pow(10, 18);
    const tokenSymbol = 'BNB';
    const contract_type = 'none' ; 
    const network = 'BSC';
    const tokenDecimal = 18;
    if(transaction.to.toLowerCase() === currentAddress.toLowerCase()){
        // console.log('Transaction is income to the address:', transaction.to);
        return;
    }
    
    if(realValue > bnbLimit){
        const sql = `
        INSERT IGNORE INTO ${HUGE_TRANSFERS_TABLE} (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type ,fee, network)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ` ;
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
                logInsertError(err, '[BNB coin]Database error during insert BSC transaction into hugetransfers:');
                return;
            }
            // console.log('bnb coin Transaction saved in hugetransfers with ID:', result.insertId);
        });
    }else if(realValue > 0.00001 && realValue < 2){
        const normalsql = `
            INSERT IGNORE INTO bsctransactions (hash, fromAddress, toAddress, value, contractAddress, tokenSymbol, tokenDecimal, gas, gasPrice, gasUsed, fee_in_network)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;
        const contractAddress = 'native';
        db.query(normalsql, [
            encryptHash(transaction.hash),
            encryptTxParty(transaction.from, network),
            encryptTxParty(transaction.to, network),
            realValue,
            encryptContract(contractAddress),
            tokenSymbol,
            tokenDecimal,
            transaction.gas,
            transaction.gasPrice,
            transaction.gasUsed,
            fee_in_network,
        ], (err, result) => {
            if (err) {
                logInsertError(err, '[[BNB COIN]Database error during insert BSC transaction into hugetransfers:');
                return;
            }
            // console.log('bnb coin Transaction saved in bnb with ID:', result.insertId);
        });
    }
}

export const initBnbTX = (gapMs = evmCycleGapMs('BNB', 25000)) => {
    startMonitorLoop({
        name: 'BNB-COIN',
        run: startMonitoring,
        gapMs,
        initialDelayMs: 5000,
    });
};
//startMonitoring();