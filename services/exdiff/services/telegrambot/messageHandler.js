import axios from 'axios';

const telegramBotToken = process.env.EXDIFF_TELEGRAM_BOT_TOKEN?.trim();
const telegramChatId = process.env.EXDIFF_TELEGRAM_CHAT_ID?.trim();

if (!telegramBotToken || !telegramChatId) {
  throw new Error(
    'Missing EXDIFF_TELEGRAM_BOT_TOKEN or EXDIFF_TELEGRAM_CHAT_ID. Set them in the monorepo root .env.',
  );
}

/** Outbound-only alerts. Source config is via the web dashboard — not Telegram. */
export async function sendMessage(message) {
  try {
    const response = await axios.post(`https://api.telegram.org/bot${telegramBotToken}/sendMessage`, {
      chat_id: telegramChatId,
      text: message,
      parse_mode: 'HTML',
    });
    return response.data;
  } catch (error) {
    console.error('[exdiff] Error sending Telegram message:', error.message);
    throw error;
  }
}

export async function sendPriceAlert(code, referencePrice, sourcePrice, source, difference, percentage) {
  const formattedreferencePrice = parseFloat(referencePrice).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 8,
  });
  const formattedSourcePrice = parseFloat(sourcePrice).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 8,
  });
  const formattedDiff = parseFloat(Math.abs(difference)).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 8,
  });
  const formattedPercentage = parseFloat(Math.abs(percentage)).toFixed(2);
  const diffEmoji = difference > 0 ? '📈' : '📉';

  const message = `
🔔 <b>Price Difference Alert</b>

<b>Currency:</b> ${code.toUpperCase()}

<b>Reference:</b> ${formattedreferencePrice} USDT
<b>${source.toUpperCase()}:</b> ${formattedSourcePrice} USDT

${diffEmoji} <b>Difference:</b> ${formattedDiff} USDT
<b>Percentage:</b> ${formattedPercentage}%

<i>⚠️ Please verify these prices and take appropriate action if needed.</i>
`;

  return sendMessage(message);
}
