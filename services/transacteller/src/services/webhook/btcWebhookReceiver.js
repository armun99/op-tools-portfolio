/**
 * QuickNode Bitcoin Webhook Receiver
 *
 * Receives push notifications from QuickNode's bitcoinWalletFilter template.
 * Each delivery covers one block that matched at least one of your watched addresses.
 * Cost: 30 credits per delivered payload (only when block matches).
 *
 * HMAC verification: HMAC-SHA256( X-QN-Nonce + X-QN-Timestamp + rawBody )
 * Secret token is set in QN_WEBHOOK_SECRET env variable.
 *
 * QuickNode Bitcoin payload shape (bitcoinWalletFilter):
 * {
 *   "data": [{
 *     "block_hash": "...",
 *     "block_number": 123456,
 *     "matchedEvents": [{
 *       "hash": "txid",
 *       "inputs":  [{ "address": "bc1q...", "value": "0.001" }],
 *       "outputs": [{ "address": "bc1q...", "value": "0.0009" }],
 *       "fee": "0.0001"
 *     }]
 *   }],
 *   "metadata": { ... }
 * }
 */

import crypto from 'node:crypto';
import { maskAddress } from '../../utils/logRedaction.js';
import { HUGE_TRANSFERS_TABLE, TRANSFER_LIMITS_TABLE } from '../../config/tables.js';
import { db } from '../../config/database.js';
import { getAddressBookLookupMap } from '../database/addressRepository.js';
import { normalizeAddressForEncryption } from '../../utils/addressCrypto.js';
import {
    extractBtcWebhookEvents,
    formatBtcTransferAlert,
    sendWebhookTelegram,
} from './webhookTelegram.js';
import {
    encryptHash,
    encryptTxParty,
    encryptContract,
    encryptedHashParam,
    encryptHugeTransferRow,
} from '../../utils/transactionCrypto.js';

const WEBHOOK_SECRET = process.env.QN_WEBHOOK_SECRET || '';

function logWebhookHeaders(headers) {
    const sig = headers['x-qn-signature'];
    console.log('[BTC webhook] headers:', JSON.stringify({
        'content-type': headers['content-type'],
        'content-encoding': headers['content-encoding'],
        'x-qn-nonce': headers['x-qn-nonce'],
        'x-qn-timestamp': headers['x-qn-timestamp'],
        'x-qn-signature': sig ? `${String(sig).slice(0, 12)}…` : undefined,
        'user-agent': headers['user-agent'],
    }, null, 2));
}

function logWebhookPayload(payload, rawBody) {
    console.log('[BTC webhook] raw body length:', rawBody?.length ?? 0);
    try {
        console.log('[BTC webhook] full payload:', JSON.stringify(payload, null, 2));
    } catch {
        console.log('[BTC webhook] full payload (string):', String(rawBody).slice(0, 50000));
    }
}

// ---------------------------------------------------------------------------
// DB helpers
// ---------------------------------------------------------------------------

const queryAsync = (sql, params = []) =>
    new Promise((resolve, reject) => {
        db.query(sql, params, (err, results) => {
            if (err) reject(err);
            else resolve(results);
        });
    });

async function fetchBtcLimit() {
    try {
        const rows = await queryAsync(
            `SELECT limit_value FROM ${TRANSFER_LIMITS_TABLE} WHERE symbol = ?`,
            ['BTC'],
        );
        return rows?.[0]?.limit_value ?? 0.05;
    } catch {
        return 0.05;
    }
}

// ---------------------------------------------------------------------------
// HMAC verification
// ---------------------------------------------------------------------------

/**
 * Verify QuickNode webhook signature.
 * Signature = HMAC-SHA256( nonce + timestamp + rawBodyString )
 */
export function verifyQnSignature(rawBody, headers) {
    if (!WEBHOOK_SECRET) {
        console.warn('[BTC webhook] QN_WEBHOOK_SECRET not set — skipping signature check');
        return true;
    }

    const nonce = headers['x-qn-nonce'];
    const timestamp = headers['x-qn-timestamp'];
    const given = headers['x-qn-signature'];

    if (!nonce || !timestamp || !given) {
        return false;
    }

    const payload = typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8');
    const hmac = crypto.createHmac('sha256', WEBHOOK_SECRET);
    hmac.update(nonce + timestamp + payload);
    const computed = hmac.digest('hex');

    return crypto.timingSafeEqual(
        Buffer.from(computed, 'hex'),
        Buffer.from(given, 'hex'),
    );
}

// ---------------------------------------------------------------------------
// Payload normalisation
// ---------------------------------------------------------------------------

/**
 * Convert one QuickNode Bitcoin matched event into the CryptoAPIs-compatible
 * shape that saveTransaction() already understands.
 *
 * QuickNode uses:  inputs[].address / inputs[].value  (satoshi string or BTC float)
 *                  outputs[].address / outputs[].value
 *                  fee  (BTC string or number)
 *
 * CryptoAPIs shape:
 *   { id, senders: [{address}], recipients: [{address, value:{amount}}], fee:{amount} }
 */
function toBtc(v) {
    if (v == null || v === '') return 0;
    const s = String(v).trim();
    const n = parseFloat(s);
    if (!Number.isFinite(n)) return 0;
    // Blockbook / QN streams send satoshi integers ("2459312").
    // bitcoinWalletFilter template sends BTC decimals ("0.021").
    if (s.includes('.')) return n;
    return n / 1e8;
}

function normaliseQnBtcTx(event) {
    const hash = event.hash || event.txid || event.transaction_hash;

    const inputList = event.inputs?.length
        ? event.inputs
        : (event.vin || []).map((v) => ({
            address: v.address || v.addresses?.[0] || '',
            value: v.value,
        }));

    const outputList = event.outputs?.length
        ? event.outputs
        : (event.vout || []).map((v) => ({
            address: v.address || v.addresses?.[0] || '',
            value: v.value,
        }));

    const senders = inputList.map((i) => ({
        address: i.address || i.from || '',
    }));

    const recipients = outputList.map((o) => ({
        address: o.address || o.to || '',
        value: { amount: String(toBtc(o.value ?? o.amount ?? 0)) },
    }));

    const feeVal = toBtc(event.fee ?? event.fees ?? 0);

    return { id: hash, senders, recipients, fee: { amount: String(feeVal) } };
}

// ---------------------------------------------------------------------------
// Save one normalised transaction (adapted from BtcCheck.js)
// ---------------------------------------------------------------------------

async function saveTransaction(item, limit, watchedAddress) {
    const hash = item.id || item.hash;
    if (!hash) return [];

    const recipients = item.recipients || [];
    const senders = item.senders || [];
    const fee = parseFloat(item.fee?.amount || 0);
    const tokenSymbol = 'BTC';
    const network = 'BTC';
    const contract_type = 'BTC';
    const normalizedAddress = watchedAddress.toLowerCase();

    const isOutgoing = senders.some((s) => s.address?.toLowerCase() === normalizedAddress);
    const isIncoming = recipients.some((r) => r.address?.toLowerCase() === normalizedAddress);

    if (!isOutgoing && !isIncoming) return [];

    const [btcRows, hugeRows] = await Promise.all([
        queryAsync('SELECT hash FROM btc WHERE hash = ?', [encryptedHashParam(hash)]),
        queryAsync(`SELECT hash FROM ${HUGE_TRANSFERS_TABLE} WHERE hash = ?`, [encryptedHashParam(hash)]),
    ]);
    if (btcRows?.length || hugeRows?.length) return [];

    const senderAddress =
        senders.length === 0 ? 'Unknown' : senders.length === 1 ? senders[0].address : 'Multiple';

    const alerts = [];

    if (isOutgoing) {
        const outputs = recipients
            .map((r) => ({ address: r.address?.toLowerCase(), amount: parseFloat(r.value?.amount || 0), raw: r.address }))
            .filter((o) => o.address && o.address !== normalizedAddress && o.amount > 0);

        if (!outputs.length) return [];
        const netSent = outputs.reduce((s, o) => s + o.amount, 0);

        for (const o of outputs) {
            if (netSent > limit) {
                await queryAsync(
                    `INSERT INTO ${HUGE_TRANSFERS_TABLE}(hash,amount,\`from\`,\`to\`,tokenSymbol,contract_type,fee,network,sent_to_telegram) VALUES(?,?,?,?,?,?,?,?,1)`,
                    [...encryptHugeTransferRow({ hash, from: senderAddress, to: o.raw, network, contract_type, amount: o.amount, tokenSymbol, fee })],
                );
                console.log(`✓ [BTC webhook] LARGE out → huge: ${o.amount} BTC to ${maskAddress(o.raw)} (${String(hash).slice(0, 16)}…)`);
            } else {
                await queryAsync(
                    'INSERT INTO btc(hash,amount,`from`,`to`,contract_type,fee) VALUES(?,?,?,?,?,?)',
                    [encryptHash(hash), o.amount, encryptTxParty(senderAddress, 'BTC'), encryptTxParty(o.raw, 'BTC'), encryptContract(contract_type), fee],
                );
                console.log(`✓ [BTC webhook] out: ${o.amount} BTC (${String(hash).slice(0, 16)}…)`);
            }
            alerts.push({ hash, amount: o.amount, from: senderAddress, to: o.raw });
        }
        return alerts;
    }

    const incoming = recipients
        .filter((r) => r.address?.toLowerCase() === normalizedAddress)
        .map((r) => ({ raw: r.address, amount: parseFloat(r.value?.amount || 0) }))
        .filter((o) => o.amount > 0);

    for (const o of incoming) {
        if (o.amount > limit) {
            await queryAsync(
                `INSERT INTO ${HUGE_TRANSFERS_TABLE}(hash,amount,\`from\`,\`to\`,tokenSymbol,contract_type,fee,network,sent_to_telegram) VALUES(?,?,?,?,?,?,?,?,1)`,
                [...encryptHugeTransferRow({ hash, from: senderAddress, to: o.raw, network, contract_type, amount: o.amount, tokenSymbol, fee })],
            );
            console.log(`✓ [BTC webhook] LARGE in → huge: ${o.amount} BTC (${String(hash).slice(0, 16)}…)`);
        } else {
            await queryAsync(
                'INSERT INTO btc(hash,amount,`from`,`to`,contract_type,fee) VALUES(?,?,?,?,?,?)',
                [encryptHash(hash), o.amount, encryptTxParty(senderAddress, 'BTC'), encryptTxParty(o.raw, 'BTC'), encryptContract(contract_type), fee],
            );
            console.log(`✓ [BTC webhook] in: ${o.amount} BTC (${String(hash).slice(0, 16)}…)`);
        }
        alerts.push({ hash, amount: o.amount, from: senderAddress, to: o.raw });
    }
    return alerts;
}

function addressBookLabel(addressBook, address) {
    if (!address || address === 'Multiple' || address === 'Unknown') return address;
    const key = normalizeAddressForEncryption(address, 'addressbook');
    return addressBook[key] || addressBook[String(address).toLowerCase()] || address;
}

// ---------------------------------------------------------------------------
// Main handler — called by the HTTP server for each POST to /webhook/btc
// ---------------------------------------------------------------------------

/**
 * Process one QuickNode BTC webhook delivery.
 * @param {Buffer} rawBody  — raw request body (already gunzip-decoded by express.raw)
 * @param {object} headers  — req.headers
 */
export async function handleBtcWebhook(rawBody, headers) {
    const receivedAt = new Date().toISOString();
    console.log(`[BTC webhook] ===== delivery @ ${receivedAt} =====`);
    logWebhookHeaders(headers);

    // 1. Parse (log body even if signature fails — useful when debugging QuickNode setup)
    let payload;
    try {
        payload = JSON.parse(rawBody.toString('utf8'));
    } catch (e) {
        console.error('[BTC webhook] Invalid JSON:', e.message);
        console.log('[BTC webhook] raw body preview:', String(rawBody).slice(0, 2000));
        await sendWebhookTelegram(`BTC webhook — invalid JSON\n${e.message}`);
        return { ok: false, status: 400, message: 'Bad JSON' };
    }

    logWebhookPayload(payload, rawBody);

    // 2. Verify signature
    if (!verifyQnSignature(rawBody, headers)) {
        console.warn('[BTC webhook] Signature mismatch — rejected');
        await sendWebhookTelegram('BTC webhook — rejected (invalid HMAC signature)');
        return { ok: false, status: 401, message: 'Invalid signature' };
    }

    const blocks = extractBtcWebhookEvents(payload);
    if (!blocks.length) {
        console.log('[BTC webhook] empty payload — no blocks / unrecognized shape');
        return { ok: true, status: 200, message: 'no data' };
    }

    const [limit, addressBook] = await Promise.all([
        fetchBtcLimit(),
        getAddressBookLookupMap().catch((err) => {
            console.warn('[BTC webhook] address book lookup failed:', err.message);
            return {};
        }),
    ]);
    let processed = 0;
    let saved = 0;

    for (const block of blocks) {
        const events = block.events || [];
        if (!events.length) continue;
        console.log(`[BTC webhook] block ${block.blockNum} — ${events.length} matched event(s)`);

        for (const event of events) {
            try {
                const normalised = normaliseQnBtcTx(event);
                const involvedAddresses = new Set([
                    ...(event.inputs || []).map((i) => (i.address || '').toLowerCase()),
                    ...(event.outputs || []).map((o) => (o.address || '').toLowerCase()),
                ]);

                const alerts = [];
                for (const addr of involvedAddresses) {
                    if (!addr) continue;
                    alerts.push(...await saveTransaction(normalised, limit, addr));
                }

                for (const alert of alerts) {
                    await sendWebhookTelegram(
                        formatBtcTransferAlert({
                            hash: alert.hash,
                            amount: alert.amount,
                            fromLabel: addressBookLabel(addressBook, alert.from),
                            toLabel: addressBookLabel(addressBook, alert.to),
                        }),
                        { markdown: true },
                    );
                    saved++;
                }
                processed++;
            } catch (err) {
                console.error('[BTC webhook] Error processing event:', err.message);
            }
        }
    }

    console.log(`[BTC webhook] done — ${processed} events processed, ${saved} alerts sent`);
    return { ok: true, status: 200, message: `processed ${processed}` };
}
