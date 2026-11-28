import './src/bootstrap/loadEnv.js';

import { updateMexcPrices } from './services/mexc/mexcPrice.js';
import { updateKucoinPrices } from './services/kucoin/kucoinPrice.js';
import { updateGatePrices } from './services/gate/gatePrice.js';
import { updateBybitPrices } from './services/bybit/bybitPrice.js';
import { updateLbankPrices } from './services/lbank/lbankPrice.js';
import { updateBingxPrices } from './services/bingx/bingxPrice.js';
import { compareAndSavePrices } from './comparePrice.js';
import { sendMessage, sendPriceAlert } from './services/telegrambot/messageHandler.js';
import { reconnectDatabase, closeDatabaseConnection, createSourcesTable } from './database/db.js';

// NOTE: Telegram is outbound-only (alerts + heartbeat). Source config is via the web dashboard.

async function updatePrices() {
    const errors = [];
    const successfulUpdates = [];
    
    // Update each exchange independently, so one failure doesn't stop others
    const updateFunctions = [
        { name: 'MEXC', fn: updateMexcPrices },
        { name: 'KuCoin', fn: updateKucoinPrices },
        { name: 'Gate.io', fn: updateGatePrices },
        { name: 'Bybit', fn: updateBybitPrices },
        { name: 'LBank', fn: updateLbankPrices },
        { name: 'BingX', fn: updateBingxPrices }
    ];
    
    for (const { name, fn } of updateFunctions) {
        try {
            await fn();
            successfulUpdates.push(name);
        } catch (error) {
            console.error(`❌ Failed to update ${name} prices:`, error.message);
            errors.push({ exchange: name, error: error.message });
        }
    }
    
    // Run comparison when at least one public exchange updated
    try {
        if (successfulUpdates.length > 0) {
            await compareAndSavePrices();
        } else {
            console.warn('⚠️ Skipping price comparison - no exchange prices available');
        }
    } catch (error) {
        console.error('❌ Error in compareAndSavePrices:', error.message);
        errors.push({ exchange: 'Price Comparison', error: error.message });
    }
    
    // Send error notification if there were failures
    if (errors.length > 0) {
        const errorMessage = `🚨 <b>Price Update Errors</b>\n\n` +
            `✅ Successful: ${successfulUpdates.join(', ') || 'None'}\n\n` +
            `❌ Failed:\n${errors.map(e => `• ${e.exchange}: ${e.error}`).join('\n')}\n\n` +
            `Time: ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Tehran' })}`;
        
        try {
            await sendMessage(errorMessage);
        } catch (telegramError) {
            console.error('❌ Failed to send error notification:', telegramError.message);
        }
    } else {
        console.log(`✅ All price updates completed successfully: ${successfulUpdates.join(', ')}`);
    }
}

// Heartbeat function to send alive notification
async function sendHeartbeat() {
    try {
        const now = new Date();
        const timeString = now.toLocaleString('en-US', {
            timeZone: 'Asia/Tehran',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });
        
        const message = `💚 <b>Bot Status: ALIVE</b>\n\nTime: ${timeString}`;
        
        await sendMessage(message);
        console.log(`💚 Heartbeat sent at ${timeString}`);
    } catch (error) {
        console.error('❌ Error sending heartbeat:', error.message);
    }
}

// Run every 15 minutes
setInterval(updatePrices, 900000);

// Send heartbeat every 4 hours (14400000 ms)
setInterval(sendHeartbeat, 14400000);

// Simple database reconnection every 6 hours
setInterval(async () => {
    console.log('🔄 Scheduled database reconnection (every 6 hours)...');
    const success = await reconnectDatabase();
    
    if (!success) {
        // Send error alert if reconnection fails
        try {
            await sendMessage(`🚨 <b>Database Reconnection Failed</b>\n\nScheduled reconnection at ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Tehran' })} failed.\n\nPlease check database connection manually.`);
        } catch (error) {
            console.error('❌ Failed to send database reconnection alert:', error.message);
        }
    }
}, 21600000); // 6 hours = 21600000 ms

// Initialize database and create tables
async function initializeApp() {
    try {
        await createSourcesTable();
        console.log('✅ Application initialized successfully');
    } catch (error) {
        console.error('❌ Failed to initialize application:', error.message);
    }
}

// Run initialization
initializeApp();

// Run once immediately
updatePrices();

// Send initial heartbeat after 5 seconds to confirm service started
setTimeout(sendHeartbeat, 5000);

// Handle graceful shutdown
process.on('SIGINT', async () => {
    console.log('\n🛑 Shutting down price monitoring service...');
    try {
        await closeDatabaseConnection();
        console.log('✅ Graceful shutdown completed');
    } catch (error) {
        console.error('❌ Error during shutdown:', error.message);
    }
    process.exit(0);
});

process.on('SIGTERM', async () => {
    console.log('\n🛑 Received SIGTERM, shutting down gracefully...');
    try {
        await closeDatabaseConnection();
        console.log('✅ Graceful shutdown completed');
    } catch (error) {
        console.error('❌ Error during shutdown:', error.message);
    }
    process.exit(0);
});

// Log that the service is running
console.log('Price monitoring service is running. Press Ctrl+C to stop.');