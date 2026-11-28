import axios from 'axios';
import fs from 'fs';
import https from 'https';
import { getExcludedSymbolsForExchange } from '../../database/db.js';

export async function updateGatePrices() {
  try {
    console.log('Fetching Gate.io prices...');

    let excludedSymbols = [];
    try {
      excludedSymbols = await getExcludedSymbolsForExchange('gate');
    } catch (dbErr) {
      console.error('Gate.io: could not load excluded symbols from DB:', dbErr.message);
    }
    
    const agent = new https.Agent({
      rejectUnauthorized: true,
      checkServerIdentity: (host, cert) => {
        // Accept the certificate for api.gate.io
        return undefined;
      }
    });

    const response = await axios.get('https://api.gateio.ws/api/v4/spot/tickers', {
      httpsAgent: agent,
      timeout: 30000, // 30 seconds timeout
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json'
      }
    });
    
    if (!response.data || !Array.isArray(response.data)) {
      throw new Error('Invalid response format from Gate.io API');
    }

    const tickers = response.data;

    // Format the data to match other exchanges format (SYMBOL_USDT:PRICE)
    const priceData = tickers
      .filter(ticker => ticker && ticker.currency_pair && ticker.currency_pair.endsWith('_USDT'))
      .filter(ticker => !excludedSymbols.includes(ticker.currency_pair.replace('_USDT', '')))
      .map(ticker => `${ticker.currency_pair}: ${ticker.last}`)
      .join('\n');

    // Write the prices to a file
    fs.writeFileSync('./services/gate/gate_prices.txt', priceData, 'utf8');
    console.log('Gate.io prices updated successfully');
  } catch (error) {
    console.error('Error fetching Gate.io prices:', error.message);
    if (error.response) {
      console.error('Response data:', error.response.data);
      console.error('Response status:', error.response.status);
      console.error('Response headers:', error.response.headers);
    }
    throw error;
  }
}
