import axios from 'axios';
import fs from 'fs';
import { getExcludedSymbolsForExchange } from '../../database/db.js';

const BINGX_TICKER_URL = 'https://open-api.bingx.com/openApi/spot/v1/ticker/price';

export async function updateBingxPrices() {
    try {
        console.log('Fetching BingX prices...');

        let excludedSymbols = [];
        try {
            excludedSymbols = await getExcludedSymbolsForExchange('bingx');
        } catch (dbErr) {
            console.error('BingX: could not load excluded symbols from DB:', dbErr.message);
        }

        const response = await axios.get(BINGX_TICKER_URL, {
            timeout: 30000,
            headers: { Accept: 'application/json' }
        });

        const { data } = response;

        if (!data || data.code !== 0 || !Array.isArray(data.data)) {
            throw new Error(
                `Invalid BingX response: ${data?.msg || data?.message || 'unknown error'}`
            );
        }

        const excludedSet = new Set(excludedSymbols.map((s) => s.toUpperCase()));

        const priceData = data.data
            .filter((item) => item?.symbol?.endsWith('_USDT') && item.trades?.[0]?.price != null)
            .filter((item) => {
                const base = item.symbol.replace(/_USDT$/, '').toUpperCase();
                return !excludedSet.has(base);
            })
            .map((item) => `${item.symbol}: ${item.trades[0].price}`)
            .join('\n');

        fs.writeFileSync('./services/bingx/bingx_prices.txt', priceData, 'utf8');
        console.log('BingX prices updated successfully');
    } catch (error) {
        console.error('Error fetching BingX prices:', error.message);
        if (error.response) {
            console.error('Response status:', error.response.status);
        }
        throw error;
    }
}
