import fs from 'fs';
import axios from 'axios';
import { getExcludedSymbolsForExchange } from '../../database/db.js';

export async function updateBybitPrices() {
    try {
        console.log('Fetching Bybit prices...');
        let excludedSymbols = [];
        try {
            excludedSymbols = await getExcludedSymbolsForExchange('bybit');
        } catch (dbErr) {
            console.error('Bybit: could not load excluded symbols from DB:', dbErr.message);
        }
        
        // Fetch prices from Bybit API with timeout
        const response = await axios.get('https://api.bybit.com/v5/market/tickers?category=spot', {
            timeout: 30000 // 30 seconds timeout
        });
        
        if (!response.data || !response.data.result || !response.data.result.list) {
            throw new Error('Invalid response format from Bybit API');
        }

        // Filter and format USDT pairs, excluding specified symbols
        const usdtPairs = response.data.result.list
            .filter(item => item.symbol && item.symbol.endsWith('USDT'))
            .filter(item => {
                const symbol = item.symbol.replace('USDT', '');
                return !excludedSymbols.includes(symbol);
            })
            .map(item => `${item.symbol}:${item.lastPrice}`)
            .join('\n');
        
        // Save to file
        fs.writeFileSync('./services/bybit/bybit_prices.txt', usdtPairs, 'utf8');
        console.log('Bybit prices updated successfully');
    } catch (error) {
        console.error('Error updating Bybit prices:', error);
        throw error;
    }
}

