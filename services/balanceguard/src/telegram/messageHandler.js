import axios from 'axios';
import { config } from '../db/config/config.js';

const telegramBotToken = config.telegram.botToken;
const NOTIFICATION_GROUP_ID = config.telegram.notificationGroupId;

async function postTelegramMessage(chatId, text, retries = 3) {
  if (!telegramBotToken) {
    console.warn('[balanceguard] Telegram bot token not set — alert skipped');
    return;
  }

  const apiUrl = `https://api.telegram.org/bot${telegramBotToken}/sendMessage`;

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await axios.post(
        apiUrl,
        {
          chat_id: chatId,
          text,
          parse_mode: 'HTML',
        },
        {
          timeout: 30000,
          headers: { 'Content-Type': 'application/json' },
        },
      );
      return;
    } catch (error) {
      console.error(
        `[balanceguard] Telegram send failed (attempt ${attempt}/${retries}):`,
        error.message,
      );
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, Math.pow(2, attempt) * 1000));
      }
    }
  }
}

/** Outbound-only alerts. Wallet/limit config is via the web dashboard — not Telegram. */
export async function sendMessageToTelegram(message) {
  if (!NOTIFICATION_GROUP_ID) {
    console.warn('[balanceguard] TELEGRAM notification group ID not set — alert skipped');
    return;
  }
  return postTelegramMessage(NOTIFICATION_GROUP_ID, message);
}
