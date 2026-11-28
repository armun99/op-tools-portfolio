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

const ETHapiKey = process.env.ARB_API_KEY || '';
const ArbapiUrl = 'https://api.etherscan.io/v2/api';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

// Function to get ARB addresses from database
async function getArbAddresses() {
    return getMonitoringAddresses('ARB');
}

// Function to process addresses with delay
async function processAddressesWithDelay(ethLimit) {
    await forEachMonitoredAddress(
        { network: 'ARB', checker: 'arb-eth-coin', delayMs: 3000 },
        async (address) => {
            await GetEthTransactions(address, ethLimit);
        },
    );
}

// Main function to start monitoring
async function startMonitoring() {
    try {
        const ethLimit = await fetchEthLimit();
        await processAddressesWithDelay(ethLimit);
    } catch (error) {
        console.error('Error in ARB ETH monitoring cycle:', error);
    }
}

async function GetEthTransactions(address, ethLimit) {
    const params = {
        chainid: 42161,
        module: 'account',
        action: 'txlist',
        address: address,  
        page: 1,
        offset: 20,
        startblock: 0,
        endblock: 999997999,
        sort: 'desc',
        apikey: ETHapiKey
    };
    
    try {
        const response = await axios.get(ArbapiUrl, { params });
        const transactions = getEtherscanTxList(response.data, { label: 'ARB ETH' });
        for (const transaction of transactions) {
            saveTransaction(transaction, address, ethLimit);
        }
    } catch (error) {
        console.error('[ARB ETH] Error:', error.message);
        throw error;
    }
}

function saveTransaction(transaction, currentAddress, ethLimit){
    const realValue= transaction.value / Math.pow(10, 18);
    const fee = transaction.gasPrice * transaction.gasUsed;
    const fee_in_network = fee / Math.pow(10, 18);
    const tokenSymbol = 'ETH';
    const contract_type = 'none' ; 
    const network = 'ARB';
    
    if(transaction.to.toLowerCase() === currentAddress.toLowerCase()){
        // console.log('Transaction is income to the address:', transaction.to);
        return;
    };
    
    if(realValue > ethLimit){
        const sql = `
        INSERT IGNORE INTO ${HUGE_TRANSFERS_TABLE} (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type ,fee, network)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ` ;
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
                logInsertError(err, 'Database error during insert ETH transaction into hugetransfers:');
                return;
            }
            // console.log('ETH coin Transaction saved in hugetransfers with ID:', result.insertId);
        });
    }else if(realValue > 0.00001 && realValue < 0.99){
        const normalsql = `
        INSERT IGNORE INTO eth_arb (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type ,fee, network)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
        db.query(normalsql, [
            encryptHash(transaction.hash),
            realValue,
            encryptTxParty(transaction.from, network),
            encryptTxParty(transaction.to, network),
            tokenSymbol,
            encryptContract(contract_type),
            fee_in_network,
            network
        ], (err, result) => {
            if (err) {
                logInsertError(err, 'Database error during insert ETH transaction into hugetransfers:');
                return;
            }
            // console.log('ETH coin Transaction saved in ETH with ID:', result.insertId);
        });
    }
}

export const initEthCoin_arb_TX = (gapMs = evmCycleGapMs('ARB', 20000)) => {
    startMonitorLoop({
        name: 'ARB-ETH',
        run: startMonitoring,
        gapMs,
        initialDelayMs: 4000,
    });
};
//startMonitoring();