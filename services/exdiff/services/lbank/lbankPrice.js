import axios from 'axios';
import fs from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
import { getExcludedSymbolsForExchange } from '../../database/db.js';

const LBANK_TICKER_URL = 'https://api.lbkex.com/v2/ticker/24hr.do';

export async function updateLbankPrices() {
    try {
        console.log('Fetching LBank prices...');

        let excludedSymbols = [];
        try {
            excludedSymbols = await getExcludedSymbolsForExchange('lbank');
        } catch (dbErr) {
            console.error('LBank: could not load excluded symbols from DB:', dbErr.message);
        }

        const response = await axios.get(LBANK_TICKER_URL, {
            params: { symbol: 'all' },
            timeout: 30000,
            headers: { Accept: 'application/json' }
        });

        const { data } = response;

        if (!data || data.error_code !== 0 || !Array.isArray(data.data)) {
            throw new Error(
                `Invalid LBank response: ${data?.msg || data?.message || 'unknown error'}`
            );
        }

        const excludedSet = new Set(excludedSymbols.map((s) => s.toUpperCase()));

        const priceData = data.data
            .filter((item) => item?.symbol?.endsWith('_usdt') && item.ticker?.latest != null)
            .filter((item) => {
                const base = item.symbol.replace(/_usdt$/i, '').toUpperCase();
                return !excludedSet.has(base);
            })
            .map((item) => `${item.symbol}: ${item.ticker.latest}`)
            .join('\n');

        fs.writeFileSync('./services/lbank/lbank_prices.txt', priceData, 'utf8');
        console.log('LBank prices updated successfully');
    } catch (error) {
        console.error('Error fetching LBank prices:', error.message);
        if (error.response) {
            console.error('Response status:', error.response.status);
        }
        throw error;
    }
}

const isDirectRun =
    process.argv[1] &&
    path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
    updateLbankPrices().catch((err) => {
        console.error('Error updating LBank prices:', err.message);
        process.exit(1);
    });
}
