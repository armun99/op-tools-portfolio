import axios from 'axios' ;
import { sendMessageToTelegram } from '../../telegram/messageHandler.js';
import fs from 'fs';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
//import {sendMattermostNotification} from '../../telegram/mattermost.js';
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load .env file from project root (3 levels up from current file)
dotenv.config({ path: join(__dirname, '../../..', '.env') });

const BSC_API_KEY = process.env.ETHERSCAN_KEY;
const CHAIN_ID = 56; // BSC Chain ID

async function lastBnbTxTime() {
    if (!BSC_API_KEY) {
        console.error('❌ ETHERSCAN_KEY not found in environment variables');
        await sendMessageToTelegram('❌ Etherscan API key not configured for BSC. Please add ETHERSCAN_KEY to .env file');
        return;
    }

    
    const BSC_address = '0xe4FB46B495A859C864907b3053DC1ef6094bF122';
    
    // Try Etherscan v2 API first, fallback to BSC API
    let response;
    
    try {
        // First try: Etherscan v2 API with chain ID 56
        const etherscanUrl = `https://api.etherscan.io/v2/api`;
        const etherscanParams = {
            chainid: CHAIN_ID,
            module: 'account',
            action: 'txlist',
            address: BSC_address,
            startblock: '51880912',
            endblock: '939999799',
            page: 1,
            offset: 1,
            sort: 'desc',
            apikey: BSC_API_KEY
        };
        
        response = await axios.get(etherscanUrl, { 
            params: etherscanParams,
            timeout: 150000
        });
        
        if (response.data.status !== '1') {
            throw new Error(`Etherscan API Error: ${response.data.message || 'Unknown error'}`);
        }
    } catch (etherscanError) {
        console.error('Etherscan API failed:', etherscanError.message);
       // await sendMessageToTelegram(`\n ❌ Error checking Binance network: ${etherscanError.message}\n`);
        return;
    }

    try {
        if (!response.data.result || response.data.result.length === 0) {
            console.log('No transactions found for this address');
            sendMessageToTelegram(`\n 🟨 Warning: No transactions found for the Binance network address\n`);
            return;
        }

        const timeStamp = response.data.result[0].timeStamp;
        console.log('Latest transaction timestamp:', timeStamp);

        if (!timeStamp) {
            console.error('Invalid timestamp received');
            return;
        }

        const transactionTime = parseInt(timeStamp) * 1000;
        const currentTime = Date.now();

        const differenceInMilliseconds = currentTime - transactionTime;
        const differenceInMinutes = Math.floor(differenceInMilliseconds / (1000 * 60));

        console.log(`Current time:`, new Date(currentTime).toISOString());
        console.log(`Last transaction time:`, new Date(transactionTime).toISOString());
        console.log(`Time difference: ${differenceInMinutes} minutes`);

        if (differenceInMinutes > 15) {
            console.log('Sending warning message - Time difference exceeds threshold');
            await sendMessageToTelegram(`\n 🟨 Warning: More than 15 mins (${differenceInMinutes} mins) have passed since last transaction in Binance network \n  `);
            
        } else {
            console.log('No warning needed - Last transaction was', differenceInMinutes, 'minutes ago');
        }
    } catch (error) {
        console.error('Error processing transaction data:', error.message);
        await sendMessageToTelegram(`\n ❌ Error processing Binance network data: ${error.message}\n`);
    }
}

export const bnbWarnning = () => {
    setInterval(() => {
        lastBnbTxTime();
    }, 295000);
}

lastBnbTxTime();

