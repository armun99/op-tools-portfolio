import fs from 'fs';
import axios from 'axios';
import { getExcludedSymbolsForExchange } from '../../database/db.js';

export async function updateKucoinPrices() {
    try {
        console.log('Fetching KuCoin prices...');
        let excludedSymbols = [];
        try {
            excludedSymbols = await getExcludedSymbolsForExchange('kucoin');
        } catch (dbErr) {
            console.error('KuCoin: could not load excluded symbols from DB:', dbErr.message);
        }
        
        // Fetch prices from KuCoin API with timeout
        const response = await axios.get('https://api.kucoin.com/api/v1/market/allTickers', {
            timeout: 30000 // 30 seconds timeout
        });
        
        // Filter and format USDT pairs, excluding specified symbols
        const usdtPairs = response.data.data.ticker
            .filter(item => item.symbol.endsWith('-USDT'))
            .filter(item => !excludedSymbols.includes(item.symbol.replace('-USDT', '')))
            .map(item => `${item.symbol}: ${item.last}`)
            .join('\n');
        
        // Save to file
        fs.writeFileSync('./services/kucoin/kucoin_prices.txt', usdtPairs, 'utf8');
        console.log('KuCoin prices updated successfully');
    } catch (error) {
        console.error('Error updating KuCoin prices:', error);
        throw error;
    }
}
