/**
 * Minimal Express HTTP server that listens for QuickNode webhook deliveries.
 *
 * Endpoints:
 *   POST /webhook/btc   — Bitcoin wallet activity (bitcoinWalletFilter)
 *   GET  /health        — alive check
 *
 * Configure in .env:
 *   WEBHOOK_PORT=3001
 *   QN_WEBHOOK_SECRET=<token from QuickNode dashboard>
 *
 * The port must be publicly reachable by QuickNode (or behind a reverse proxy / ngrok).
 * QuickNode's delivery IP: 141.148.40.227
 */

import express from 'express';
import { handleBtcWebhook } from './btcWebhookReceiver.js';

const PORT = parseInt(process.env.WEBHOOK_PORT || '3001', 10);

export function startWebhookServer() {
    const app = express();

    // Raw body parser — body-parser auto-decompresses gzip, leaving uncompressed JSON in req.body.
    // We need the raw Buffer for HMAC verification.
    app.use(
        express.raw({
            type: '*/*',
            limit: '10mb',
        }),
    );

    // Health check
    app.get('/health', (_req, res) => {
        res.status(200).json({ ok: true, service: 'transacteller-webhooks' });
    });

    // QuickNode Bitcoin wallet webhook
    app.post('/webhook/btc', async (req, res) => {
        try {
            const result = await handleBtcWebhook(req.body, req.headers);
            res.status(result.status).json({ ok: result.ok, message: result.message });
        } catch (err) {
            console.error('[webhook server] Unhandled error on /webhook/btc:', err.message);
            res.status(500).json({ ok: false, message: 'internal error' });
        }
    });

    app.listen(PORT, () => {
        console.log(`[webhook server] listening on port ${PORT}`);
        console.log(`[webhook server] BTC endpoint → POST http://YOUR_SERVER:${PORT}/webhook/btc`);
    });
}
