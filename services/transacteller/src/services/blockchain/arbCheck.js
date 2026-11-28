import axios from "axios";
import { HUGE_TRANSFERS_TABLE, TRANSFER_LIMITS_TABLE } from '../../config/tables.js';
import { db } from '../../config/database.js';
import { getMonitoringAddresses } from '../database/addressRepository.js';
import { evmCycleGapMs, forEachMonitoredAddress, startMonitorLoop } from '../monitoring/monitorRunner.js';
import { encryptHash, encryptTxParty, encryptContract, encryptedHashParam, encryptHugeTransferRow } from '../../utils/transactionCrypto.js';
import { logInsertError } from '../../utils/dbInsert.js';
import { getEtherscanTxList } from './etherscanTxList.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const arbApiKey = process.env.ARB_API_KEY || '';
const arbApiUrl = 'https://api.etherscan.io/v2/api';

// Define whitelist of ARB contract addresses in lowercase
const whitelistedContracts = [
    '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9',
    '0x912ce59144191c1204e64559fe8253a0e49e6548',
    '0x09e18590e8f76b6cf471b3cd75fe1a1a9d2b2c2b',
    '0x539bde0d7dbd336b79148aa742883198bbf60342',
    '0xfa296fca3c7dba4a92a42ec0b5e2138da3b29050',
    '0xaf88d065e77c8cC2239327C5EDb3A432268e5831',
    '0x6985884C4392D348587B19cb9eAAf157F13271cd',
    '0xfc5A1A6EB076a2C7aD06eD22C90d7E710E35ad0a',
    '0x82e3A8F066a6989666b031d916c43672085b1582',
    '0x4Cb9a7AE498CEDcBb5EAe9f25736aE7d428C9D66',
    '0x37a645648dF29205C6261289983FB04ECD70b4B3',
    '0x1337420dED5ADb9980CFc35f8f2B054ea86f8aB1',
    '0xDA10009cBd5D07dd0CeCc66161FC93D7c9000da1',
    '0x5575552988A3A80504bBaeB1311674fCFd40aD4B',
    '0x6fD58f5a2F3468e35fEb098b5F59F04157002407',
    



].map(address => address.toLowerCase());

// Get the directory path in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Fetch token transfer limits from ${TRANSFER_LIMITS_TABLE} table
async function fetchTokenTransferLimits() {
    return new Promise((resolve, reject) => {
        db.query(`SELECT symbol, limit_value FROM ${TRANSFER_LIMITS_TABLE}`, (err, results) => {
            if (err) {
                reject(err);
            } else {
                const limits = {};
                results.forEach(row => {
                    // Clean up the symbol by removing quotes and special characters
                    const cleanSymbol = row.symbol
                        .replace(/['"""]/g, '') // Remove single/double quotes and special quotes
                        .replace(/\s+/g, '') // Remove spaces
                        .trim(); // Trim any extra whitespace
                    limits[cleanSymbol] = row.limit_value;
                });
                resolve(limits);
            }
        });
    });
}

// Function to get ARB addresses from database
async function getArbAddresses() {
    return getMonitoringAddresses('ARB');
}

// Function to process addresses with delay
async function processAddressesWithDelay(tokenTransferLimits) {
    await forEachMonitoredAddress(
        { network: 'ARB', checker: 'arb', delayMs: 3000 },
        async (address) => {
            await getArbTransaction(address, tokenTransferLimits);
        },
    );
}

// Main function to start monitoring
async function startMonitoring() {
    try {
        const addresses = await getArbAddresses();
        //console.log('Current Processing address:', addresses);
        const tokenTransferLimits = await fetchTokenTransferLimits();
        await processAddressesWithDelay(tokenTransferLimits);
       
    } catch (error) {
        console.error('Error in ARB token monitoring cycle:', error);
    }
}

async function getArbTransaction(address, tokenTransferLimits) {
    const params = {
        chainid: 42161,
        module: 'account',
        action: 'tokentx',
        address: address,
        page: 1,
        offset: 24,
        startblock: 0,
        endblock: 999999999,
        sort: 'desc',
        apikey: arbApiKey
    };
    
    try {
        const response = await axios.get(arbApiUrl, { params });
        const transactions = getEtherscanTxList(response.data, { label: 'ARB' });
        for (const transaction of transactions) {
            saveTransaction(transaction, address, tokenTransferLimits);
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

function saveTransaction(transaction, currentAddress, tokenTransferLimits) {
    const valueInHumanReadableFormat = (transaction.value / Math.pow(10, transaction.tokenDecimal)).toFixed(3);
    const fee = transaction.gasPrice * transaction.gasUsed;
    const fee_in_network = fee / Math.pow(10, 18);

    // Check if the transaction's contract address is in the whitelist
    if (!whitelistedContracts.includes(transaction.contractAddress.toLowerCase())) {
        //console.log('Token Limits:');
        Object.entries(tokenTransferLimits).forEach(([symbol, value]) => {
           // console.log(`${symbol}: ${value}`);
        });
        // console.log(`Transaction with non-whitelisted contract detected: ${transaction.contractAddress}`);
        return; // Skip this transaction
    }
    if (transaction.from.toLowerCase() !== currentAddress.toLowerCase()) {
      //  console.log(`Skipping input transaction from address: ${transaction.from}`);
        return; // Skip input transactions
    }

    // Clean the transaction token symbol to match our tokenTransferLimits format
    const cleanTokenSymbol = transaction.tokenSymbol
        .replace(/['"""]/g, '') // Remove single/double quotes and special quotes
        .replace(/\s+/g, '') // Remove spaces
        .trim(); // Trim any extra whitespace
    
    // Get the transfer limit from the ${TRANSFER_LIMITS_TABLE} table
    const transferLimit = tokenTransferLimits[cleanTokenSymbol] || 0.0000000001;

    // Check if the transaction value exceeds the defined limit
    if (transferLimit && parseFloat(valueInHumanReadableFormat) > transferLimit) {
        // If the value exceeds the limit, insert into `hugetransfers`
        const sqlHugeAmount = `
            INSERT IGNORE INTO ${HUGE_TRANSFERS_TABLE} (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type ,fee, network)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `;
        const network = 'ARB';
        // console.log('Inserting ARB token transaction into hugetransfers:', transaction.hash);

        db.query(sqlHugeAmount, encryptHugeTransferRow({
            hash: transaction.hash,
            from: transaction.from,
            to: transaction.to,
            network,
            contract_type: transaction.contractAddress,
            amount: valueInHumanReadableFormat,
            tokenSymbol: transaction.tokenSymbol,
            fee: fee_in_network,
        }), (err, result) => {
            if (err) {
                logInsertError(err, '[ARB TOKENS]Database error during insert ARB transaction into hugetransfers:');
                return;
            }
            // console.log('ARB token Transaction saved in hugetransfers with ID:', result.insertId);
        });

    } else {
        // If the value does not exceed the limit, insert into the original table 'arbtransactions'
        const sqlOriginalTable = `
            INSERT IGNORE INTO arbtransfers (hash, \`from\`, \`to\`, amount, currency, contract_type, fee, network)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `;
        
        // console.log('Inserting transaction into arbtransactions:', transaction.hash);

        db.query(sqlOriginalTable, [
            encryptHash(transaction.hash),
            encryptTxParty(transaction.from.toLowerCase(), 'ARB'),
            encryptTxParty(transaction.to.toLowerCase(), 'ARB'),
            valueInHumanReadableFormat,
            transaction.tokenSymbol,
            encryptContract(transaction.contractAddress),
            fee_in_network,
            'ARB'
        ], (err, result) => {
            if (err) {
                logInsertError(err, 'Database error during insert into arbtransactions:');
                return;
            }
            // console.log('Transaction saved in arbtransactions with ID:', result.insertId);
        });
    }
}

export const initarb = (gapMs = evmCycleGapMs('ARB', 25000)) => {
    startMonitorLoop({
        name: 'ARB',
        run: startMonitoring,
        gapMs,
        initialDelayMs: 3000,
    });
};
//startMonitoring();