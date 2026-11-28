import axios from 'axios' ;
import { sendMessageToTelegram } from '../../telegram/messageHandler.js';
import fs from 'fs';

const TRON_API_KEYS = [
    '3046d6a0-5a4f-4d49-8e99-9f21011c6411',
    'db2df189-4948-4942-9b99-49a1de1178b4',
    'fa9f81c0-d8f5-4cf6-bce8-b395df603bee',
    'abe30f51-f844-4d46-8093-75dcd9a4c472',
    '473667b5-24d4-489f-be04-b0ac066a1807'
];

let currentApiKeyIndex = 0;
const MAX_RETRIES = 3;
const BASE_DELAY = 5000; // 5 seconds

function getNextApiKey() {
    const apiKey = TRON_API_KEYS[currentApiKeyIndex];
    currentApiKeyIndex = (currentApiKeyIndex + 1) % TRON_API_KEYS.length;
    return apiKey;
}

async function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function checkTransactionTime( trc20Id) {
    const baseUrl = 'https://apilist.tronscanapi.com';
    const endpoint = '/api/transfer/trx';
    //const routes = JSON.parse(fs.readFileSync('routes.json', 'utf8'));
    const address = 'TVyotxxafdNUC12ZQg9SAvhdf8pT5jgVgW';
    const params = new URLSearchParams({
      address: address,
      trc20Id : trc20Id ,
      start: 0,
      limit: 1,
      direction: 0,
      reverse: true,
      db_version: 1,
      start_timestamp: '',
      end_timestamp: ''
    });
  
    let lastError;
    
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        const currentApiKey = getNextApiKey();
        console.log(`🔑 [TRXWARNNING.JS] Attempt ${attempt}/${MAX_RETRIES} - Using API key ${currentApiKeyIndex}/${TRON_API_KEYS.length}`);
        
        const response = await axios.get(`${baseUrl}${endpoint}?${params.toString()}`, {
          headers: {
            'TRON-API-Key': currentApiKey,
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
          },
          timeout: 30000
        });
  
        // First check if we have data and it's not empty
        if (!response.data || !response.data.data || response.data.data.length === 0) {
          console.log('No transaction data found');
          await sendMessageToTelegram(`\n 🟥 Warning: No transaction data found for Tron network address ${address}\n`);
          return;
        }
    
        // Access the nested properties of the response object
        const Data = response.data;
        const blockTimestamp = Data.data[0].block_timestamp;
        console.log(blockTimestamp)
        if (blockTimestamp) {
          const currentTime = Date.now();
          // Calculate difference in minutes
          const timeDifferenceInMinutes = Math.floor((currentTime - blockTimestamp) / 60000);
          const timeThreshold = 20; // 15 minutes threshold
    
          console.log(`Current time: ${new Date(currentTime).toISOString()}`);
          console.log(`Last transaction time: ${new Date(blockTimestamp).toISOString()}`);
          console.log(`Time difference: ${timeDifferenceInMinutes} minutes`);
          console.log(`Warning threshold: ${timeThreshold} minutes`);
    
          if (timeDifferenceInMinutes > timeThreshold) {
            await sendMessageToTelegram(`\n 🟥 Warning: More than ${timeThreshold} mins (${timeDifferenceInMinutes} mins) have passed since last transaction in Tron network \n`);

          } else {
            console.log(`No problems - Last transaction was ${timeDifferenceInMinutes} minutes ago`);
          }
        } else {
          console.log('Timestamp not found in the response.');
          await sendMessageToTelegram(`\n 🟥 Warning: Could not find timestamp in Tron network transaction data\n`);
        }
        return; // Success, exit retry loop
        
      } catch (error) {
        lastError = error;
        
        console.error(`🔴 [TRXWARNNING.JS] Attempt ${attempt}/${MAX_RETRIES} failed:`, {
          file: 'trxWarnning.js',
          function: 'checkTransactionTime',
          address: address,
          trc20Id: trc20Id,
          message: error.message,
          status: error.response?.status,
          statusText: error.response?.statusText,
          timestamp: new Date().toISOString()
        });
        
        if (error.response?.status === 429) {
          console.log(`Rate limit hit, waiting longer before retry...`);
          const delay = BASE_DELAY * Math.pow(2, attempt);
          if (attempt < MAX_RETRIES) {
            console.log(`Waiting ${delay/1000} seconds before retry...`);
            await sleep(delay);
          }
        } else if (attempt < MAX_RETRIES) {
          const delay = BASE_DELAY * attempt;
          console.log(`Waiting ${delay/1000} seconds before retry...`);
          await sleep(delay);
        }
      }
    }
    
    // All retries failed
    if (lastError) {
      console.error('🔴 [TRXWARNNING.JS] All retries failed:', lastError.message);
      
      if (lastError.response?.status === 429) {
       console.log('🔴 [TRXWARNNING.JS] Rate limit (429) error in TRON transaction checking system.');
      } else {
        await sendMessageToTelegram(`\n ❌ Error checking Tron network after ${MAX_RETRIES} attempts: ${lastError.message}\n`);
      }
    }
}

export const trxWarnning = () =>{

    setInterval(() => {
        checkTransactionTime('TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t');
    }, 307000); 
}

