import axios from "axios";
import { HUGE_TRANSFERS_TABLE, TRANSFER_LIMITS_TABLE } from '../../config/tables.js';
import { db } from '../../config/database.js';
import { getMonitoringAddresses } from '../database/addressRepository.js';
import { encryptHash, encryptTxParty, encryptContract, encryptedHashParam, encryptHugeTransferRow } from '../../utils/transactionCrypto.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { ETH_SCAN_API_KEY } from '../../config/etherscan.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const limitsPath = path.join(__dirname, '..', '..', '..', 'limits.json');
const tokenTransferLimits = JSON.parse(fs.readFileSync(limitsPath, 'utf8'));
const ftmLimit = tokenTransferLimits.FTM;

// Function to get FTM addresses from database
async function getFtmAddresses() {
    return getMonitoringAddresses('FTM');
}

// Function to add delay between requests
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

// Fetch FTM limit from ${TRANSFER_LIMITS_TABLE} table
async function fetchFtmLimit() {
    return new Promise((resolve, reject) => {
        db.query(`SELECT limit_value FROM ${TRANSFER_LIMITS_TABLE} WHERE symbol = ?`, ['FTM'], (err, results) => {
            if (err) {
                reject(err);
            } else if (results.length === 0) {
                resolve(800); // fallback default
            } else {
                resolve(results[0].limit_value);
            }
        });
    });
}

// Function to process addresses with delay
async function processAddressesWithDelay(ftmLimit) {
    try {
        // Get addresses from database
        const addresses = await getFtmAddresses();
        // console.log('Current Processing address:', addresses);
        // Process each address with a delay
        for (const address of addresses) {
            try {
                await getFtmTransaction(address, ftmLimit);
                // Wait 5 seconds between each address check to prevent rate limiting
                await delay(5000);
            } catch (error) {
                console.error(`[FTM] Error processing FTM address ${address}:`, error);
                continue; // Continue with next address even if one fails
            }
        }
    } catch (error) {
        console.error('[FTM] Error in processAddressesWithDelay:', error);
    }
}

// Function to start monitoring
async function startMonitoring() {
    console.log('[FTM] Starting monitoring cycle...');
    const ftmLimit = await fetchFtmLimit();
    await processAddressesWithDelay(ftmLimit);
    console.log('[FTM] Monitoring cycle completed');
}

async function getFtmTransaction(address, ftmLimit) {
    const ftmApiUrl = 'https://api.etherscan.io/v2/api';
    const params = {
        chainid: 250,
        module: 'account',
        action: 'txlist',
        address: address,
        page: 1,
        offset: 10,
        startblock: 0,
        endblock: 999997999999,
        sort: 'desc',
        apikey: ETH_SCAN_API_KEY
    }
    try {
        const response = await axios.get(ftmApiUrl, { params });
        const transactions = response.data.result;
        if (Array.isArray(transactions)) {
            transactions.forEach(transaction => {
                saveTransaction(transaction, address, ftmLimit);
            });
        } else {
            // console.log('[FTM] No transactions found or invalid response for address:', address);
        }
    } catch (error) {
        console.error('[FTM] Error:', error.message);
    }
}

function saveTransaction(transaction, currentAddress, ftmLimit) {
    const realAmount = transaction.value / Math.pow(10,18);
    const fee = transaction.gasPrice * transaction.gasUsed;
    const fee_in_network = fee / Math.pow(10, 18);

    const network = 'S';
    const tokenSymbol = 'SONIC';
    
    if (transaction.to.toLowerCase() === currentAddress.toLowerCase()) {
        // console.log('[FTM] Transaction is income to the address:', transaction.to);
        return;
    }

    if (transaction.to.toLowerCase() === transaction.from.toLowerCase()) {
        // console.log('[FTM] Transaction is self-transfer:', transaction.to);
        return;
    }

    if (realAmount > ftmLimit) {
        const hugesql = `
        INSERT INTO ${HUGE_TRANSFERS_TABLE}(hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `;
        db.query(hugesql, encryptHugeTransferRow({
            hash: transaction.hash,
            from: transaction.from,
            to: transaction.to,
            network,
            contract_type: transaction.contractAddress,
            amount: realAmount,
            tokenSymbol,
            fee: fee_in_network,
        }), (err, result) => {
            if (err) {
                console.error('[FTM] Database error during insert sonic transaction into hugetransfers:', err.message);
                return;
            }
            // console.log('[FTM] Inserted sonic transaction into hugetransfers:', result.InsertId);
        });
    } else {
        const sql = `
        INSERT INTO ftmtransfers(hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `;
        const fromAddress = transaction.from.toLowerCase();
        const toAddress = transaction.to.toLowerCase();
        db.query(sql, [
            encryptHash(transaction.hash),
            realAmount,
            encryptTxParty(fromAddress, network),
            encryptTxParty(toAddress, network),
            tokenSymbol,
            encryptContract(transaction.contractAddress),
            fee_in_network,
            network
        ], (err, result) => {
            if (err) {
                console.error('[FTM] Database error during insert sonic transaction into ftmtransfers:', err.message);
                return;
            }
            // console.log('[FTM] Inserted sonic transaction into ftmtransfers:', result.insertId);
        });
    }
}

export const initFtmTX = (FtmRequestCycle = 100000) => {
    // Initial run
    //startMonitoring();
    
    // Set up interval
    setInterval(async () => {
        await startMonitoring();
    }, FtmRequestCycle);
}

//startMonitoring();