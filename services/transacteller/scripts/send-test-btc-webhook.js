#!/usr/bin/env node
/**
 * Send a signed fake QuickNode BTC webhook (same HMAC as production).
 *
 * Nginx on example.com only allows QuickNode IPs on POST /webhook/btc,
 * so from your laptop hit the container directly:
 *
 *   ssh -N -L 3001:127.0.0.1:3001 USER@SERVER
 *   npm run test:btc-webhook
 *
 * Or run this on the server itself (no tunnel):
 *   npm run test:btc-webhook
 *
 * Custom URL:
 *   npm run test:btc-webhook -- --url http://127.0.0.1:3001/webhook/btc
 */
import crypto from 'node:crypto';
import '../src/bootstrap/loadEnv.js';

function argValue(name, fallback) {
    const idx = process.argv.indexOf(name);
    if (idx === -1 || !process.argv[idx + 1]) return fallback;
    return process.argv[idx + 1];
}

const url = argValue('--url', process.env.BTC_WEBHOOK_TEST_URL || 'http://127.0.0.1:3001/webhook/btc');
const secret = process.env.QN_WEBHOOK_SECRET || '';

const payload = {
    data: [
        {
            block_hash: '0000000000000000000testblockhash00000000000000000000000000000000',
            block_number: 999999,
            matchedEvents: [
                {
                    hash: `test_webhook_${Date.now()}`,
                    fee: '0.00012',
                    inputs: [{ address: 'bc1qtestfromaddress0000000000000000000000', value: '0.021' }],
                    outputs: [{ address: 'bc1qtesttoaddress000000000000000000000000', value: '0.020' }],
                },
            ],
        },
    ],
    metadata: { source: 'local-test-script' },
};

const rawBody = JSON.stringify(payload);
const nonce = crypto.randomBytes(16).toString('hex');
const timestamp = String(Math.floor(Date.now() / 1000));

const headers = {
    'content-type': 'application/json',
    'x-qn-nonce': nonce,
    'x-qn-timestamp': timestamp,
};

if (secret) {
    const hmac = crypto.createHmac('sha256', secret);
    hmac.update(nonce + timestamp + rawBody);
    headers['x-qn-signature'] = hmac.digest('hex');
} else {
    console.warn('QN_WEBHOOK_SECRET is empty — server may accept unsigned body, or reject it.');
}

console.log(`POST ${url}`);

let response;
try {
    response = await fetch(url, { method: 'POST', headers, body: rawBody });
} catch (err) {
    const cause = err.cause || err;
    console.error(`request failed: ${cause.code || ''} ${cause.message || err.message}`);
    if (cause.code === 'ECONNREFUSED') {
        console.error('\nNothing is listening on this machine at port 3001.');
        console.error('The webhook runs on the server. Either:');
        console.error('  1. SSH into the server and run:  npm run test:btc-webhook');
        console.error('  2. From Windows, open a tunnel first, then retry:');
        console.error('       ssh -N -L 3001:127.0.0.1:3001 root@172.86.124.155');
    }
    process.exit(1);
}

const text = await response.text();
console.log(`status ${response.status}`);
console.log(text);

if (!response.ok) {
    if (response.status === 403) {
        console.error('\n403 = nginx blocked your IP. Do not POST to https://example.com/webhook/btc.');
        console.error('Run the test on the server, or tunnel: ssh -N -L 3001:127.0.0.1:3001 root@172.86.124.155');
    }
    process.exit(1);
}
