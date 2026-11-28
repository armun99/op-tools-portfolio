import axios from 'axios';
import { sendMessageToTelegram } from '../../telegram/messageHandler.js';
import fs from 'fs';
import dotenv from 'dotenv';
import {sendMattermostNotification} from '../../telegram/mattermost.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';


const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load .env file from project root (3 levels up from current file)
const envPath = join(__dirname, '../../..', '.env');
console.log('📁 Loading .env from:', envPath);
dotenv.config({ path: envPath });

const ETH_API_KEY = process.env.ETHERSCAN_KEY;
const BSC_API_KEY = process.env.ETHERSCAN_KEY;

console.log('🔑 ETHERSCAN_KEY loaded:', ETH_API_KEY ? `${ETH_API_KEY.substring(0, 5)}...` : 'NOT FOUND');
//const ETH_address = '0xdEC723FFD070d8896482b1caE15F1fB295b91c2c';

async function lastEthTxTime() {
    // Updated to V2 API endpoint
    const url = 'https://api.etherscan.io/v2/api';
   // const routes = JSON.parse(fs.readFileSync('routes.json', 'utf8'));
   // const ETH_address = routes.ETH.H;
    
    // Check if API key is loaded
    if (!ETH_API_KEY) {
        console.error('❌ ETHERSCAN_KEY not found in environment variables');
        await sendMessageToTelegram('❌ Etherscan API key not configured. Please add ETHERSCAN_KEY to .env file');
        return;
    }
    
    const params = {
        chainid: '1', // Ethereum mainnet chainid (required for V2 API)
        module: 'account',
        action: 'txlist',
        address: '0xdEC723FFD070d8896482b1caE15F1fB295b91c2c',
        startblock: '1',
        endblock: '999999999',
        page: 1,
        offset: 1,
        sort: 'desc',
        apikey: ETH_API_KEY
    };

    try {
        const response = await axios.get(url, { params });
        console.log('API Response:', JSON.stringify(response.data, null, 2));

        if (response.data.status === '0') {
            console.error('API Error:', response.data.message || 'Unknown error');
            await sendMessageToTelegram(`\n ❌ Ethereum API Error: ${response.data.message}\n`);
            return;
        }

        if (!response.data.result || response.data.result.length === 0) {
            console.log('No transactions found for this address');
            await sendMessageToTelegram(`\n 💠 Warning: No transactions found for the Ethereum network address\n`);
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
        const timeThreshold = 50; // Set threshold to 15 minutes

        console.log(`Current time:`, new Date(currentTime).toISOString());
        console.log(`Last transaction time:`, new Date(transactionTime).toISOString());
        console.log(`Time difference: ${differenceInMinutes} minutes`);
        console.log(`Warning threshold: ${timeThreshold} minutes`);

        if (differenceInMinutes > timeThreshold) {
            console.log('Sending warning message - Time difference exceeds threshold');
            await sendMessageToTelegram(`\n 🟦 Warning: More than ${timeThreshold} mins (${differenceInMinutes} mins) have passed since last transaction in Ethereum network \n  `);
            await sendMattermostNotification(`\n 🟦 Warning: More than ${timeThreshold} mins (${differenceInMinutes} mins) have passed since last transaction in Ethereum network \n  `);
            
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
        await sendMessageToTelegram(`\n ❌ Error checking Ethereum network: ${error.message}\n`);
    }
}

export const ethWarnning = () => {
    setInterval(() => {
        lastEthTxTime();
    }, 300000);
}

lastEthTxTime(); 

