import axios from 'axios';

const botToken = process.env.TRANSACTELLER_TELEGRAM_BOT_TOKEN?.trim();
const groupId = process.env.TRANSACTELLER_TELEGRAM_GROUP_ID?.trim();

export function isWebhookTelegramConfigured() {
    return Boolean(botToken && groupId);
}

function maskChatId(id) {
    if (!id) return '(unset)';
    const s = String(id);
    if (s.length <= 6) return '***';
    return `${s.slice(0, 4)}…${s.slice(-4)}`;
}

function firstAddress(item) {
    if (!item) return '';
    if (typeof item.address === 'string') return item.address;
    if (Array.isArray(item.addresses) && item.addresses[0]) return item.addresses[0];
    return item.from || item.to || '';
}

/**
 * QuickNode may send either:
 *   { data: [{ block_number, matchedEvents: [{ hash, inputs, outputs }] }] }
 *   { transactions: [{ txid, blockHeight, vin: [{ addresses, value }], vout: [...] }] }
 */
export function extractBtcWebhookEvents(payload) {
    if (Array.isArray(payload)) {
        return payload.flatMap((block) => extractFromBlock(block));
    }

    if (payload?.data?.length) {
        return payload.data.flatMap((block) => extractFromBlock(block));
    }

    if (payload?.transactions?.length) {
        return [{
            blockNum: payload.transactions[0].blockHeight ?? payload.transactions[0].block_number ?? '?',
            blockHash: payload.transactions[0].blockHash ?? payload.transactions[0].block_hash,
            events: payload.transactions.map(txToEvent),
        }];
    }

    return [];
}

function extractFromBlock(block) {
    const events = (block.matchedEvents ?? block.transactions ?? block.events ?? []).map(txToEvent);
    return [{
        blockNum: block.block_number ?? block.blockNumber ?? block.blockHeight ?? '?',
        blockHash: block.block_hash ?? block.blockHash,
        events,
    }];
}

function txToEvent(tx) {
    const inputs = tx.inputs || (tx.vin || []).map((v) => ({
        address: firstAddress(v),
        value: v.value,
    }));
    const outputs = tx.outputs || (tx.vout || []).map((v) => ({
        address: firstAddress(v),
        value: v.value,
    }));
    return {
        hash: tx.hash || tx.txid || tx.transaction_hash || '',
        fee: tx.fee ?? tx.fees,
        inputs,
        outputs,
    };
}

/**
 * On startup: confirm bot token + group id reach the intended Telegram chat.
 */
export async function verifyWebhookTelegramDestination() {
    if (!isWebhookTelegramConfigured()) {
        console.warn('[BTC webhook] Telegram not configured — set TRANSACTELLER_TELEGRAM_BOT_TOKEN and TRANSACTELLER_TELEGRAM_GROUP_ID');
        return false;
    }

    try {
        const me = await axios.get(`https://api.telegram.org/bot${botToken}/getMe`, { timeout: 15000 });
        if (!me.data?.ok) {
            console.error('[BTC webhook] Telegram getMe failed:', me.data?.description || 'unknown');
            return false;
        }
        const username = me.data.result?.username || '?';
        console.log(`[BTC webhook] Telegram bot: @${username}`);

        const chat = await axios.get(`https://api.telegram.org/bot${botToken}/getChat`, {
            timeout: 15000,
            params: { chat_id: groupId },
        });
        if (!chat.data?.ok) {
            console.error('[BTC webhook] Telegram getChat failed:', chat.data?.description || 'unknown');
            console.error(`[BTC webhook] GROUP_ID=${maskChatId(groupId)} — use full supergroup id (-100…) and ensure bot is in the group`);
            return false;
        }

        const title = chat.data.result?.title || chat.data.result?.username || '(unknown chat)';
        const type = chat.data.result?.type || '?';
        console.log(`[BTC webhook] Telegram destination: "${title}" (${type}, id ${maskChatId(groupId)})`);
        return true;
    } catch (error) {
        const detail = error.response?.data?.description || error.message;
        console.error('[BTC webhook] Telegram verify failed:', detail);
        return false;
    }
}

export async function sendWebhookTelegram(message, { markdown = false } = {}, retries = 3) {
    if (!isWebhookTelegramConfigured()) {
        console.warn('[BTC webhook] Telegram not configured (TRANSACTELLER_TELEGRAM_BOT_TOKEN / GROUP_ID)');
        return false;
    }

    const apiUrl = `https://api.telegram.org/bot${botToken}/sendMessage`;
    const text = message.length > 4000 ? `${message.slice(0, 3990)}…` : message;
    const body = {
        chat_id: groupId,
        text,
        disable_web_page_preview: true,
    };
    if (markdown) body.parse_mode = 'Markdown';

    try {
        const response = await axios.post(apiUrl, body, { timeout: 30000 });
        if (!response.data?.ok) {
            throw new Error(response.data?.description || 'Telegram API returned ok=false');
        }
        const msgId = response.data.result?.message_id;
        const deliveredChat = response.data.result?.chat?.id;
        console.log(`[BTC webhook] Telegram sent (message_id=${msgId}, chat_id=${deliveredChat})`);
        return true;
    } catch (error) {
        const detail = error.response?.data?.description || error.message;
        if (markdown && String(detail).toLowerCase().includes('parse')) {
            console.warn('[BTC webhook] Markdown rejected, retrying as plain text');
            return sendWebhookTelegram(message, { markdown: false }, retries);
        }
        console.error('[BTC webhook] Telegram send failed:', detail);
        if (retries > 0 && (error.code === 'ETIMEDOUT' || error.code === 'ECONNRESET')) {
            await new Promise((r) => setTimeout(r, 5000));
            return sendWebhookTelegram(message, { markdown }, retries - 1);
        }
        return false;
    }
}

function formatBtcAmount(amount) {
    const n = Number(amount);
    if (!Number.isFinite(n)) return String(amount);
    return n.toFixed(8).replace(/\.?0+$/, '');
}

/**
 * Same layout as checkDB huge-transfer alerts (checkDB.js BTC branch).
 */
export function formatBtcTransferAlert({ hash, amount, fromLabel, toLabel }) {
    const displayAmount = formatBtcAmount(amount);
    return (
        `⚡ *BTC Webhook Alert*\n\n` +
        `Amount: \`${displayAmount} BTC\`\n` +
        `From: ${fromLabel}\n` +
        `To: ${toLabel}\n\n` +
        `[View on Blockchair](https://blockchair.com/bitcoin/transaction/${hash})`
    );
}
