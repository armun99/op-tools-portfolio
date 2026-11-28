import axios from 'axios';
import { HUGE_TRANSFERS_TABLE, TRANSFER_LIMITS_TABLE } from '../../config/tables.js';
import {db} from '../../config/database.js' ;
import { getMonitoringAddresses } from '../database/addressRepository.js';
import { encryptHash, encryptTxParty, encryptContract, encryptedHashParam, encryptHugeTransferRow } from '../../utils/transactionCrypto.js';
import { forEachMonitoredAddress, startMonitorLoop } from '../monitoring/monitorRunner.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const limitsPath = path.join(__dirname, '..', '..', '..', 'limits.json');
const tokenTransferLimits = JSON.parse(fs.readFileSync(limitsPath, 'utf8'));        

// Delay function
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

// Function to get TON addresses from database
async function getTonAddresses() {
    return getMonitoringAddresses('TON');
}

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

async function getTonTransactions(address, tokenTransferLimits) {
    const url = `https://tonapi.io/v2/accounts/${address}/events?limit=10`;

    for (let attempt = 0; attempt < 4; attempt++) {
        try {
            const response = await axios.get(url);
            const events = response.data?.events || [];

            for (const event of events) {
                await saveTransaction(event, address, tokenTransferLimits);
                await delay(1000);
            }
            return;
        } catch (error) {
            const status = error.response?.status;
            if (status === 429 && attempt < 3) {
                const waitMs = 5000 * (attempt + 1);
                console.warn(`[TON] Rate limited, retry in ${waitMs}ms`);
                await delay(waitMs);
                continue;
            }
            console.error('[TON] Error fetching data:', error.response?.data || error.message);
            return;
        }
    }
}

function saveTransaction(event, currentAddress, tokenTransferLimits) {
    const actions = event.actions;  // This is an array
    if (!actions || actions.length === 0) {
        // console.log('[TON] No actions found for event:', event);
        return;
    }

    // Assuming the first action is the relevant one (you may need to modify if there are multiple actions)
    const action = actions[0]; 

    const type = action.type;
    

    if (type === 'TonTransfer') {
        const tonTransfer = action.TonTransfer; 

        if (!tonTransfer) {
            // console.log('[TON] TonTransfer not found in action:', action);
            return;
        }

        //console.log('main address:', currentAddress); // Log the TonTransfer object for debugging
        const sender = tonTransfer.sender; // Sender details
        const recipient = tonTransfer.recipient; // Recipient details
        const amount = tonTransfer.amount; // Amount of TON being transferred
        const formattedAmount = (amount / 1e9).toFixed(4); 
        const fee = 1; 
        //console.log(sender.address, currentAddress);
        if(sender.address !== currentAddress){
            // console.log('[TON] Skipping incoming transaction');
            return;
        }
        const TonLimit = tokenTransferLimits.TON;
        //console.log(TonLimit);
        if (formattedAmount > TonLimit ) {
            const hugesql = `
            INSERT INTO ${HUGE_TRANSFERS_TABLE}(hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `;
            db.query(hugesql, encryptHugeTransferRow({
                hash: event.event_id,
                from: sender.address,
                to: recipient.address,
                network: 'TON',
                contract_type: 'native',
                amount: formattedAmount,
                tokenSymbol: 'TON',
                fee,
            }), (err, result) => {
                if (err) {
                    console.error(`[TON] Database error during insert TON to ${HUGE_TRANSFERS_TABLE}:`, err.message);
                    return;
                }
                // console.log(`[TON] Large transaction saved in ${HUGE_TRANSFERS_TABLE} with ID:`, result.insertId);
            });
        } else if (formattedAmount > 0.00001) {
            const smallsql = `
            INSERT INTO tontransfers(hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `;
            db.query(smallsql, [
                encryptHash(event.event_id),
                formattedAmount,
                encryptTxParty(sender.address, 'TON'),
                encryptTxParty(recipient.address, 'TON'),
                'TON',
                encryptContract('native'),
                fee,
                'TON'
            ], (err, result) => {
                if (err) {
                    console.error('[TON] Database error during insert TON to tontransfers:', err.message);
                    return;
                }
                // console.log('[TON] Transaction saved in tontransfers with ID:', result.insertId);
            });
        }
    } else if (type === 'JettonTransfer') {
        const jettonTransfer = action.JettonTransfer;  // Access JettonTransfer in the action

        if (!jettonTransfer) {
            // console.log('[TON] JettonTransfer not found in action:', action);
            return;
        }
        //console.log('main address in jettons:', currentAddress);
        const sender = jettonTransfer.sender; // Sender details
        const recipient = jettonTransfer.recipient; // Recipient details
        const amount = jettonTransfer.amount; // Amount of Jetton being transferred
        const jetton = jettonTransfer.jetton; // Jetton details
        const symbol = jetton.symbol;
        const decimals = jetton.decimals; 
        const jettonAddress ='unknown'; 
        const formattedAmount = (amount / Math.pow(10, decimals)).toFixed(decimals);
        const network = 'TON';
        const fee = 1; // Dummy fee, you can adjust as needed

        if(sender.address !== currentAddress){
            // console.log('[TON] Skipping incoming jetton transaction');
            return;
        }
        
        if (formattedAmount > tokenTransferLimits[symbol]) {

            const hugesql = `
            INSERT INTO ${HUGE_TRANSFERS_TABLE}(hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `;
            //const testaddr = 'testing';
            //const testaddr2 = 'testing2';
            //console.log('jettonAddress',jettonAddress);
            db.query(hugesql, encryptHugeTransferRow({
                hash: event.event_id,
                from: sender.address,
                to: recipient.address,
                network,
                contract_type: jettonAddress,
                amount: formattedAmount,
                tokenSymbol: symbol,
                fee,
            }), (err, result) => {
                if (err) {
                    console.error(`[TON] Database error during insert jetton to ${HUGE_TRANSFERS_TABLE}:`, err.message);
                    return;
                }
                // console.log(`[TON] Large jetton transaction saved in ${HUGE_TRANSFERS_TABLE} with ID:`, result.insertId);
            });
        } else if (formattedAmount > 0.00001) {
            const smallsql = `
            INSERT INTO tontransfers(hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `;

            db.query(smallsql, [
                encryptHash(event.event_id),
                formattedAmount,
                encryptTxParty(sender.address, network),
                encryptTxParty(recipient.address, network),
                symbol,
                encryptContract(jettonAddress),
                fee,
                network
            ], (err, result) => {
                if (err) {
                    console.error('[TON] Database error during insert jetton to tontransfers:', err.message);
                    return;
                }
                // console.log('[TON] Jetton transaction saved in tontransfers with ID:', result.insertId);
            });
        }
    }
}

// Function to process addresses with delay
async function processAddressesWithDelay(tokenTransferLimits) {
    await forEachMonitoredAddress(
        { network: 'TON', checker: 'ton', delayMs: 1500, concurrency: 2 },
        async (address) => {
            await getTonTransactions(address, tokenTransferLimits);
        },
    );
}

// Function to start monitoring
async function startMonitoring() {
    console.log('[TON] Starting monitoring cycle...');
    const tokenTransferLimits = await fetchTokenTransferLimits();
    await processAddressesWithDelay(tokenTransferLimits);
    console.log('[TON] Monitoring cycle completed');
}

export const initTon = (gapMs = 20000) => {
    startMonitorLoop({
        name: 'TON',
        run: startMonitoring,
        gapMs,
        initialDelayMs: 9000,
    });
};