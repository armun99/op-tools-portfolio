#!/usr/bin/env node
/**
 * Test Transacteller Telegram credentials (same as BTC webhook + checkDB).
 * Run on server: npm run test:telegram -w @op-tools/transacteller
 */
import '../src/bootstrap/loadEnv.js';
import {
    sendWebhookTelegram,
    verifyWebhookTelegramDestination,
} from '../src/services/webhook/webhookTelegram.js';

const ok = await verifyWebhookTelegramDestination();
if (!ok) process.exit(1);

const sent = await sendWebhookTelegram(
    '🔔 Test from transacteller — if you see this, BTC webhook Telegram is configured correctly.',
    { markdown: false },
);
process.exit(sent ? 0 : 1);
