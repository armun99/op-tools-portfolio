import fs from 'fs';
import { sendMessage } from './services/telegrambot/messageHandler.js';
import path from 'path';
import { getAllSources } from './database/db.js';

// Configuration for critical price difference thresholds
const internal_threshold = 4; // Default internal-vs-source when per-currency threshold is unset
const sources_threshold_default = 5; // Default source-vs-other-exchanges when sources_threshold is unset

// Function to check source exchange price against others
function checkSourceAgainstOthers(sourceExchange, sourcePrice, allPrices, code, effectiveSourcesThreshold) {
  const significantDiffs = [];
  
  for (const [exchange, price] of Object.entries(allPrices)) {
    // Skip if it's the source exchange or internal reference or if price is null
    if (exchange === sourceExchange || exchange === 'KuCoin' || !price) continue;
    
    const diff = ((sourcePrice - price) / price) * 100;
    if (Math.abs(diff) > effectiveSourcesThreshold) {
      significantDiffs.push({
        exchange,
        price,
        difference: diff
      });
    }
  }

  if (significantDiffs.length > 0) {
    const sourceEmoji =
      sourceExchange === 'mexc' ? '🟣' :
      sourceExchange === 'kucoin' ? '🔵' :
      sourceExchange === 'bybit' ? '🟡' :
      sourceExchange === 'LBank' ? '🔴' :
      sourceExchange === 'BingX' ? '🔷' :
      '🟢';
    const message = `
⚠️ <b>${code}/USDT Source Price Variation</b>

Source ${sourceEmoji} <b>${sourceExchange.toUpperCase()}</b> price differs from other exchanges:
• Source Price: ${sourcePrice.toFixed(6)}

Significant differences:
${significantDiffs.map(diff => 
  `${diff.exchange === 'MEXC' ? '🟣' : diff.exchange === 'KuCoin' ? '🔵' : diff.exchange === 'Bybit' ? '🟡' : diff.exchange === 'LBank' ? '🔴' : diff.exchange === 'BingX' ? '🔷' : '🟢'} ${diff.exchange}: ${diff.price.toFixed(6)}
  Diff: ${Math.abs(diff.difference).toFixed(2)}%`
).join('\n')}

`;

    // Send to Telegram
    sendMessage(message).catch(error => {
      console.error('Failed to send source comparison Telegram message:', error.message);
    });

    // Console log for monitoring
    console.log('\n=== ⚠️ Source Price Variation Alert ===');
    console.log(`${code}: Source ${sourceExchange.toUpperCase()} differs from ${significantDiffs.length} other exchanges`);
  }
}

// Function to get exchange-specific symbol
function getExchangeSymbol(currency, exchange) {
    // First priority: Use exchange_code from database if available for the relevant price source
    if ((currency.exchange_code && currency.exchange_code.trim() !== '' && currency.exchange_code.trim().toLowerCase() !== 'null') && currency.price_source === exchange) {
        console.log(`🔄 Using exchange_code: ${currency.code} → ${currency.exchange_code} for ${exchange}`);
        return currency.exchange_code;
    }
    
    // Second priority: Check exchangeSymbols.json for special cases (fallback only)
    try {
        const symbolMappings = JSON.parse(fs.readFileSync('exchangeSymbols.json', 'utf8'));
        if (symbolMappings[exchange]?.[currency.code]) {
            const mappedSymbol = symbolMappings[exchange][currency.code];
            //console.log(`🔄 Fallback symbol mapping: ${currency.code} → ${mappedSymbol} for ${exchange}`);
            return mappedSymbol;
        }
    } catch (error) {
        console.warn(`⚠️ Error reading exchangeSymbols.json: ${error.message}`);
    }
    
    // Default to the standard symbol
    console.log(`🔄 Using default symbol: ${currency.code} for ${exchange}`);
    return currency.code;
}

function getLbankPairKey(symbol) {
    const s = String(symbol).toLowerCase();
    return s.endsWith('_usdt') ? s : `${s}_usdt`;
}

export async function compareAndSavePrices() {
    try {
        // Read all price files
        // Reference market = KuCoin (public). No proprietary exchange dependency.
        const mexcPrices = fs.readFileSync(path.join('./services/mexc/mexc_prices.json'), 'utf8').split('\n').reduce((acc, line) => {
            const [sym, price] = line.split(':').map(s => s.trim());
            if (sym && price) acc[sym] = parseFloat(price);
            return acc;
        }, {});
        const kucoinPrices = fs.readFileSync(path.join('./services/kucoin/kucoin_prices.txt'), 'utf8').split('\n').reduce((acc, line) => {
            const [sym, price] = line.split(':').map(s => s.trim());
            if (sym && price) acc[sym] = parseFloat(price);
            return acc;
        }, {});
        const gatePrices = fs.readFileSync(path.join( './services/gate/gate_prices.txt'), 'utf8').split('\n').reduce((acc, line) => {
            const [sym, price] = line.split(':').map(s => s.trim());
            if (sym && price) acc[sym] = parseFloat(price);
            return acc;
        }, {});
        const bybitPrices = fs.readFileSync(path.join('./services/bybit/bybit_prices.txt'), 'utf8').split('\n').reduce((acc, line) => {
            const [sym, price] = line.split(':').map(s => s.trim());
            if (sym && price) acc[sym] = parseFloat(price);
            return acc;
        }, {});
        const lbankPricesPath = path.join('./services/lbank/lbank_prices.txt');
        const lbankPrices = fs.existsSync(lbankPricesPath)
            ? fs.readFileSync(lbankPricesPath, 'utf8').split('\n').reduce((acc, line) => {
                const [sym, price] = line.split(':').map(s => s.trim());
                if (sym && price) acc[sym] = parseFloat(price);
                return acc;
            }, {})
            : {};
        const bingxPricesPath = path.join('./services/bingx/bingx_prices.txt');
        const bingxPrices = fs.existsSync(bingxPricesPath)
            ? fs.readFileSync(bingxPricesPath, 'utf8').split('\n').reduce((acc, line) => {
                const [sym, price] = line.split(':').map(s => s.trim());
                if (sym && price) acc[sym] = parseFloat(price);
                return acc;
            }, {})
            : {};
        
        // Fetch sources from the database
        const sources = await new Promise((resolve, reject) => {
            getAllSources((err, results) => {
                if (err) reject(err);
                else resolve(results);
            });
        });

        // Compare prices
        const comparisons = sources.map(source => {
            const { code, price_source, exchange_code } = source;

            // Skip rows with missing required fields
            if (!code || !price_source) {
                console.warn(`⚠️ Skipping invalid source row (missing code or price_source):`, source);
                return { code: code || 'unknown', skipped: true, reason: 'Missing code or price_source' };
            }

            // Skip sources with price_source set to "disable"
            if (price_source === 'disable') {
                return { code, skipped: true, reason: 'Price comparison disabled for this source' };
            }
            
            // Get exchange-specific symbols
            const mexcSymbol = getExchangeSymbol(source, 'mexc');
            const kucoinSymbol = getExchangeSymbol(source, 'kucoin');
            const gateSymbol = getExchangeSymbol(source, 'gateio');
            const bybitSymbol = getExchangeSymbol(source, 'bybit');
            const lbankSymbol = getExchangeSymbol(source, 'lbank');
            const bingxSymbol = getExchangeSymbol(source, 'bingx');

            // Get prices using correct symbols
            const mexcPrice = mexcPrices[`${mexcSymbol}USDT`];
            const kucoinPrice = kucoinPrices[`${kucoinSymbol}-USDT`];
            const gatePrice = gatePrices[`${gateSymbol}_USDT`];
            const bybitPrice = bybitPrices[`${bybitSymbol}USDT`];
            const lbankPrice = lbankPrices[getLbankPairKey(lbankSymbol)];
            const bingxPrice = bingxPrices[`${bingxSymbol}_USDT`];

            // Public reference market (KuCoin) — replaces proprietary exchange dependency
            const referencePrice = kucoinPrice ?? kucoinPrices[`${code}-USDT`];
            if (!referencePrice) return { code, error: 'Price not found in KuCoin (reference)' };

            let externalPrice = null;
            let sourceSymbol = code;
            if (price_source === 'mexc') {
                externalPrice = mexcPrice;
                sourceSymbol = mexcSymbol;
            } else if (price_source === 'kucoin') {
                // Reference is already KuCoin — compare against MEXC (or next available)
                externalPrice = mexcPrice ?? gatePrice ?? bybitPrice;
                sourceSymbol = mexcSymbol;
            } else if (price_source === 'gateio') {
                externalPrice = gatePrice;
                sourceSymbol = gateSymbol;
            } else if (price_source === 'bybit') {
                externalPrice = bybitPrice;
                sourceSymbol = bybitSymbol;
            } else if (price_source === 'lbank') {
                externalPrice = lbankPrice;
                sourceSymbol = lbankSymbol;
            } else if (price_source === 'bingx') {
                externalPrice = bingxPrice;
                sourceSymbol = bingxSymbol;
            }

            if (!externalPrice) {
                console.warn(`⚠️ Price lookup failed for ${code}:`);
                console.warn(`  - Source: ${price_source}`);
                console.warn(`  - Symbol used: ${sourceSymbol}`);
                console.warn(`  - Exchange code: ${exchange_code || 'none'}`);
                console.warn(`  - Available symbols in ${price_source}:`, 
                    price_source === 'mexc' ? Object.keys(mexcPrices).filter(k => k.includes(sourceSymbol.substring(0, 3))).slice(0, 5) :
                    price_source === 'kucoin' ? Object.keys(kucoinPrices).filter(k => k.includes(sourceSymbol.substring(0, 3))).slice(0, 5) :
                    price_source === 'gateio' ? Object.keys(gatePrices).filter(k => k.includes(sourceSymbol.substring(0, 3))).slice(0, 5) :
                    price_source === 'bybit' ? Object.keys(bybitPrices).filter(k => k.includes(sourceSymbol.substring(0, 3))).slice(0, 5) :
                    price_source === 'lbank' ? Object.keys(lbankPrices).filter(k => k.includes(sourceSymbol.substring(0, 3).toLowerCase())).slice(0, 5) :
                    price_source === 'bingx' ? Object.keys(bingxPrices).filter(k => k.includes(sourceSymbol.substring(0, 3).toUpperCase())).slice(0, 5) : []
                );
                return { code, error: `Price not found in ${price_source} for symbol ${sourceSymbol}`, source: price_source, symbolUsed: sourceSymbol };
            }

            const referencePriceNum = parseFloat(referencePrice);
            const priceDifference = externalPrice - referencePriceNum;
            const percentageDifference = ((priceDifference / referencePriceNum) * 100);

            // Skip if percentage is Infinity or NaN
            if (!isFinite(percentageDifference) || isNaN(percentageDifference)) {
                return { code, error: 'Invalid percentage difference' };
            }

            // Use per-currency threshold if set, otherwise fall back to global internal_threshold
            const effectiveThreshold = (source.threshold !== null && source.threshold !== undefined)
                ? parseFloat(source.threshold)
                : internal_threshold;

            const result = {
                code,
                referencePrice: referencePriceNum,
                kucoinPrice,
                mexcPrice,
                gatePrice,
                bybitPrice,
                lbankPrice,
                bingxPrice,
                source: price_source,
                difference: priceDifference.toFixed(6),
                percentageDiff: `${percentageDifference.toFixed(2)}%`,
                threshold: effectiveThreshold
            };

            const effectiveSourcesThreshold =
                source.sources_threshold !== null && source.sources_threshold !== undefined
                    ? parseFloat(source.sources_threshold)
                    : sources_threshold_default;

            // Check source against other exchanges
            const allPrices = {
              'MEXC': mexcPrice,
              'KuCoin': kucoinPrice,
              'Gate.io': gatePrice,
              'Bybit': bybitPrice,
              'LBank': lbankPrice,
              'BingX': bingxPrice
            };
            // Map price_source to exchange name for comparison
            const exchangeNameMap = {
              'mexc': 'MEXC',
              'kucoin': 'KuCoin',
              'gateio': 'Gate.io',
              'bybit': 'Bybit',
              'lbank': 'LBank',
              'bingx': 'BingX'
            };
            const exchangeName = exchangeNameMap[price_source] || price_source;
            checkSourceAgainstOthers(
                exchangeName,
                externalPrice,
                allPrices,
                code,
                effectiveSourcesThreshold,
            );

            // Send alert for significant reference-market differences
            if (Math.abs(percentageDifference) > effectiveThreshold) {
                // Get emoji based on which exchange is the source
                const sourceEmoji =
                    price_source === 'mexc' ? '🟣' :
                    price_source === 'kucoin' ? '🔵' :
                    price_source === 'bybit' ? '🟡' :
                    price_source === 'lbank' ? '🔴' :
                    price_source === 'bingx' ? '🔷' :
                    '🟢';
                const trendEmoji = percentageDifference > 0 ? '📈' : '📉';
                
                // Format other exchange prices with their symbols
                const otherPrices = [];
                if (mexcPrice && price_source !== 'mexc') {
                    otherPrices.push(`🟠 MEXC (${mexcSymbol}): ${mexcPrice.toFixed(6)}`);
                }
                if (kucoinPrice && price_source !== 'kucoin') {
                    otherPrices.push(`🟢 KuCoin (${kucoinSymbol}): ${kucoinPrice.toFixed(6)}`);
                }
                if (gatePrice && price_source !== 'gateio') {
                    otherPrices.push(`🔵 Gate.io (${gateSymbol}): ${gatePrice.toFixed(6)}`);
                }
                if (bybitPrice && price_source !== 'bybit') {
                    otherPrices.push(`🟡 Bybit (${bybitSymbol}): ${bybitPrice.toFixed(6)}`);
                }
                if (lbankPrice && price_source !== 'lbank') {
                    otherPrices.push(`🔴 LBank (${getLbankPairKey(lbankSymbol)}): ${lbankPrice.toFixed(6)}`);
                }
                if (bingxPrice && price_source !== 'bingx') {
                    otherPrices.push(`🔷 BingX (${bingxSymbol}_USDT): ${bingxPrice.toFixed(6)}`);
                }
                
                // Create Telegram message with symbol information
                const message = `
${trendEmoji} <b>${code}/USDT Reference Price Alert</b>

Source Exchange ${sourceEmoji} <b>${price_source.toUpperCase()}</b>
• Source Symbol: ${sourceSymbol}
• Source Price: ${externalPrice.toFixed(6)}
• Reference (KuCoin) Price: ${referencePriceNum.toFixed(6)}
• Diff: ${Math.abs(percentageDifference).toFixed(2)}%

Other Exchanges:
${otherPrices.join('\n')}
`;

                // Send to Telegram
                sendMessage(message).catch(error => {
                    console.error('Failed to send Telegram message:', error.message);
                });

                // Console log for monitoring
                console.log('\n=== 🚨 Reference Price Alert ===');
                console.log(`${code}: ${Math.abs(percentageDifference).toFixed(2)}% difference with ${price_source.toUpperCase()}`);
            }

            return result;
        });

        // Save the comparison results
        fs.writeFileSync('price_comparisons.json', JSON.stringify(comparisons, null, 2), 'utf8');
        console.log('\nPrice comparisons saved to price_comparisons.json');
        
        // Show summary of significant differences
        const significantDiffs = comparisons.filter(c => 
            !c.error && Math.abs(parseFloat(c.percentageDiff)) > (c.threshold ?? internal_threshold)
        );
        
        if (significantDiffs.length > 0) {
            console.log(`\nFound ${significantDiffs.length} pairs with differences greater than ${internal_threshold}%`);
        } else {
            console.log('\nNo significant price differences found.');
        }
    } catch (error) {
        console.error('Error in compareAndSavePrices:', error.message);
    }
}