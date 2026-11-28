#!/usr/bin/env node
/**
 * مقدار را پایین بگذار، بعد:  node scripts/encrypt-show.js
 */

import crypto from 'crypto';

// ============ اینجا را عوض کن ============
const KEY = '9fK2xQ7mLp8VnR4zT1wYc6JdE3uH5sR';

const INPUT = '0xe4FB46B495A859C864907b3053DC1ef6094bF122';
const TYPE = 'address'; // 'address' | 'hash'
const NETWORK = 'addressbook'; // فقط برای address: TRON, ETH, addressbook, ...
// ========================================

const PREFIX = 'enc:v1:';
const EVM = new Set(['ETH', 'BSC', 'POL', 'MATIC', 'ARB', 'OP', 'FTM', 'BASE', 'AVAX', 'BNB']);

function aesKey(secret) {
    return crypto.createHash('sha256').update(secret).digest();
}

function encrypt(kind, plain, network = '') {
    const trimmed = plain.trim();
    let ivSeed;
    let normalized = trimmed;

    if (kind === 'address') {
        if (EVM.has(network.toUpperCase()) || network === 'addressbook') {
            normalized = trimmed.toLowerCase();
        }
        ivSeed = `monitoring-addresses:v1|${network}|${normalized}`;
    } else {
        normalized = trimmed.toLowerCase();
        ivSeed = `monitoring-sensitive:v1|tx-hash|${normalized}`;
    }

    const iv = crypto.createHash('sha256').update(ivSeed).digest().subarray(0, 12);
    const cipher = crypto.createCipheriv('aes-256-gcm', aesKey(KEY), iv);
    const body = Buffer.concat([cipher.update(trimmed, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return PREFIX + Buffer.concat([iv, tag, body]).toString('base64');
}

if (!INPUT.trim()) {
    console.error('INPUT را پر کن');
    process.exit(1);
}

const out = TYPE === 'hash'
    ? encrypt('hash', INPUT)
    : encrypt('address', INPUT, NETWORK);

console.log(out);
