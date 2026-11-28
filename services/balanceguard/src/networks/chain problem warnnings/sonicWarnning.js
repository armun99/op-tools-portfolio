import axios from 'axios';
import { sendMessageToTelegram } from '../../telegram/messageHandler.js';
import fs from 'fs';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import {sendMattermostNotification} from '../../telegram/mattermost.js';
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load .env file from project root (3 levels up from current file)
dotenv.config({ path: join(__dirname, '../../..', '.env') });

const SONIC_API_KEY = process.env.ETHERSCAN_KEY;

async function lastSonicTxTime() {
    if (!SONIC_API_KEY) {
        console.error('❌ ETHERSCAN_KEY not found in environment variables');
        await sendMessageToTelegram('❌ Etherscan API key not configured for Sonic. Please add ETHERSCAN_KEY to .env file');
        return;
    }

    // Use Etherscan's unified V2 API with Sonic Chain ID
    const url = 'https://api.etherscan.io/v2/api';
    const params = {
        chainid: '146', // Sonic mainnet chain ID (required for V2 API)
        module: 'account',
        action: 'txlist',
        address: '0x0B6D907f5cB2DE0566e12dff2A065ec462c0e4A4',
        page: 1,
        offset: 1,
        sort: 'desc',
        apikey: SONIC_API_KEY
    };

    try {
        const response = await axios.get(url, { params });
        console.log('API Response:', JSON.stringify(response.data, null, 2));

        if (response.data.status === '0') {
            console.error('API Error:', response.data.message || 'Unknown error');
            await sendMessageToTelegram(`\n ❌ Sonic API Error: ${response.data.message}\n`);
            return;
        }

        if (!response.data.result || response.data.result.length === 0) {
            console.log('No transactions found for this address');
            await sendMessageToTelegram(`\n ⬛️ Warning: No transactions found for the Sonic network address\n`);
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
        const timeThreshold = 600000; // Set threshold to 600 minutes (10 hours)

        console.log(`Current time:`, new Date(currentTime).toISOString());
        console.log(`Last transaction time:`, new Date(transactionTime).toISOString());
        console.log(`Time difference: ${differenceInMinutes} minutes`);
        console.log(`Warning threshold: ${timeThreshold} minutes`);

        if (differenceInMinutes > timeThreshold) {
            console.log('Sending warning message - Time difference exceeds threshold');
            await sendMessageToTelegram(`\n ⬛️ Warning: More than ${timeThreshold} mins (${differenceInMinutes} mins) have passed since last transaction in Sonic network \n  `);
            await sendMattermostNotification(`\n ⬛️ Warning: More than ${timeThreshold} mins (${differenceInMinutes} mins) have passed since last transaction in Sonic network \n  `);
        } else {
            console.log('No warning needed - Last transaction was', differenceInMinutes, 'minutes ago');
        }
    } catch (error) {
        console.error('Error details:', {
            message: error.message,
            response: error.response?.data,
            status: error.response?.status
        });
        // Send error notification to Telegram
        await sendMessageToTelegram(`\n ❌ Error checking Sonic network: ${error.message}\n`);
    }
}

export const sonicWarnning = () => {
    setInterval(() => {
        lastSonicTxTime();
    }, 323000);
}

//lastSonicTxTime(); 

