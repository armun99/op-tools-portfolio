/**
 * Standalone BTC webhook server — no chain monitors, no Telegram bot polling.
 *
 * PARKED by default: main Transacteller uses CryptoAPIs initbtc() instead.
 * Keep this entrypoint for later reuse. If you start it, disable initbtc()
 * in index.js so BTC is not processed twice.
 *
 * Run from repo root:
 *   npm run start:btc-webhook
 *
 * Or from services/transacteller:
 *   npm run start:webhook
 *
 * Docker (explicit profile):
 *   docker compose -f docker-compose.btc-webhook.yml --profile btc-webhook up -d --build
 */
process.env.TELEGRAM_BOT_POLL = 'false';

import './src/bootstrap/logRedaction.js';
import { startWebhookServer } from './src/services/webhook/webhookServer.js';
import {
    isWebhookTelegramConfigured,
    sendWebhookTelegram,
    verifyWebhookTelegramDestination,
} from './src/services/webhook/webhookTelegram.js';

console.log('[btc-webhook-only] Starting BTC webhook server (monitors disabled, bot polling disabled)');
console.log(`[btc-webhook-only] Telegram alerts: ${isWebhookTelegramConfigured() ? 'enabled' : 'DISABLED — set TRANSACTELLER_TELEGRAM_* in .env'}`);
console.log(`[btc-webhook-only] Port: ${process.env.WEBHOOK_PORT || 3001}`);

void verifyWebhookTelegramDestination().then(async (ok) => {
    if (ok) {
        await sendWebhookTelegram('✅ BTC webhook is online — transfer alerts will appear in this chat.', { markdown: false });
    }
});

startWebhookServer();
