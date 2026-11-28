import { db } from "../../config/database.js";
import { sendMessageToTelegram } from "../../bot/bot.js";
import { getAddressBookLookupMap } from "./addressRepository.js";
import { decryptHugeTransferRow, usdtBscContractDbValues } from "../../utils/transactionCrypto.js";
import { INPUT_TRANSFERS_TABLE } from "../../config/tables.js";

const [USDT_BSC_CONTRACT_ENC, USDT_BSC_CONTRACT_PLAIN] = usdtBscContractDbValues();
const skippedUndecryptable = new Set();

const queryAsync = (sql, params) =>
  new Promise((resolve, reject) => {
    db.query(sql, params, (err, results) => {
      if (err) reject(err);
      else resolve(results);
    });
  });

async function skipUndecryptableTransfer(tableName, rawRow, error) {
  const rowKey = `${tableName}:${rawRow.hash}`;
  if (!skippedUndecryptable.has(rowKey)) {
    skippedUndecryptable.add(rowKey);
    console.warn(
      `[checkDB] Skipping undecryptable transfer (hash=${String(rawRow.hash).slice(0, 24)}...): ${error.message}`
    );
    if (!process.env.ADDRESS_ENCRYPTION_KEY_LEGACY) {
      console.warn('[checkDB] Set ADDRESS_ENCRYPTION_KEY_LEGACY in .env to read older encrypted transfers.');
    }
  }

  await queryAsync(
    'UPDATE ?? SET sent_to_telegram = 1 WHERE hash = ? AND sent_to_telegram = 0',
    [tableName, rawRow.hash]
  );
}

async function processTransferRow(tableName, rawRow, addressBook, buildMessage) {
  let row;
  try {
    row = decryptHugeTransferRow(rawRow);
  } catch (error) {
    await skipUndecryptableTransfer(tableName, rawRow, error);
    return;
  }

  const fromLower = (row.from || '').toLowerCase();
  const toLower = (row.to || '').toLowerCase();
  const fromLabel = addressBook[fromLower] || row.from;
  const toLabel = addressBook[toLower] || row.to;

  await sendMessageToTelegram(buildMessage(row, fromLabel, toLabel));

  await queryAsync(
    'UPDATE ?? SET sent_to_telegram = 1 WHERE hash = ? AND sent_to_telegram = 0',
    [tableName, rawRow.hash]
  );
}

async function DBConnection(tableName) {
  try {
    const addressBook = await getAddressBookLookupMap();

    const sql = `
        SELECT hash, \`from\`, \`to\`, amount, contract_type, tokenSymbol, fee, network
        FROM ??
        WHERE amount > 0.0000001 
        AND sent_to_telegram = 0
        AND fee != 0
        AND NOT (network = 'BSC' AND (contract_type = ? OR contract_type = ?))
        ORDER BY ID DESC
        LIMIT 10`;

    const results = await queryAsync(sql, [
      tableName,
      USDT_BSC_CONTRACT_ENC,
      USDT_BSC_CONTRACT_PLAIN,
    ]);

    if (results.length === 0) return;

    for (const rawRow of results) {
      try {
        await processTransferRow(tableName, rawRow, addressBook, (row, fromLabel, toLabel) => {
          if (row.network === "BSC") {
            return `💰 Currency: ${row.tokenSymbol}  \n \n 🔀** Amount:** ${row.amount}  \n \n 🌐 [Network](https://bscscan.com/tx/${row.hash}) :#${row.network}\n \n📥 **Sender Address:** ${fromLabel} \n \n📤 **Receiver Address:** ${toLabel}  `;
          } else if (row.network === "TRON") {
            return `💰 Currency: ${row.tokenSymbol}  \n \n 🔀** Amount:** ${row.amount}  \n \n 🌐 [Network](https://tronscan.org/#/transaction/${row.hash}) :#${row.network}\n \n📥 **Sender Address:** ${fromLabel} \n \n📤 **Receiver Address:** ${toLabel}  `;
          } else if (row.network === "TON") {
            return `💰 Currency: ${row.tokenSymbol}  \n \n 🔀** Amount:** ${row.amount}  \n \n 🌐 [Network](https://tonviewer.com/transaction/${row.hash}) :#${row.network}\n \n📥 **Sender Address:** ${fromLabel} \n \n📤 **Receiver Address:** ${toLabel}  `;
          } else if (row.network === "ERC20") {
            return `💰 Currency: ${row.tokenSymbol}  \n \n 🔀** Amount:** ${row.amount}  \n \n 🌐 [Network](https://etherscan.io/tx/${row.hash}) :#${row.network}\n \n📥 **Sender Address:** ${fromLabel} \n \n📤 **Receiver Address:** ${toLabel}  `;
          } else if (row.network === "AVAX") {
            return `💰 Currency: ${row.tokenSymbol}  \n \n 🔀** Amount:** ${row.amount}  \n \n 🌐 [Network](https://snowscan.xyz//tx/${row.hash}) :#${row.network}\n \n📥 **Sender Address:** ${fromLabel} \n \n📤 **Receiver Address:** ${toLabel}  `;
          } else if (row.network === "ARB") {
            return `💰 Currency: ${row.tokenSymbol}  \n \n 🔀** Amount:** ${row.amount}  \n \n 🌐 [Network](https://arbiscan.io/tx/${row.hash}) :#${row.network}\n \n📥 **Sender Address:** ${fromLabel} \n \n📤 **Receiver Address:** ${toLabel}  `;
          } else if (row.network === "SOL") {
            const solHash = String(row.hash || '').split('#')[0];
            return `💰 Currency: ${row.tokenSymbol}  \n \n 🔀** Amount:** ${row.amount}  \n \n 🌐 [Network](https://solscan.io/tx/${solHash}) :#${row.network}\n \n📥 **Sender Address:** ${fromLabel} \n \n📤 **Receiver Address:** ${toLabel}  `;
          } else if (row.network === "POL") {
            return `💰 Currency: ${row.tokenSymbol}  \n \n 🔀** Amount:** ${row.amount}  \n \n 🌐 [Network](https://polygonscan.com/tx/${row.hash}) :#${row.network}\n \n📥 **Sender Address:** ${fromLabel} \n \n📤 **Receiver Address:** ${toLabel}  `;
          } else if (
            row.network === "BTC" ||
            row.network === "DOGE" ||
            row.network === "LTC"  ||
            row.network === "BCH" ||
            row.network === "DASH"
          ) {
            const blockchairCoin =
              row.network === "DASH" ? "dash" : String(row.network).toLowerCase();
            return `💰 Currency: ${row.tokenSymbol}  \n \n 🔀** Amount:** ${row.amount}  \n \n 🌐 [Network](https://blockchair.com/${blockchairCoin}/transaction/${row.hash}) :#${row.network}\n \n📥 **Sender Address:** ${fromLabel} \n \n📤 **Receiver Address:** ${toLabel}  `;
          } else if (row.network === "XRP") {
            return `💰 Currency: ${row.tokenSymbol}  \n \n 🔀** Amount:** ${row.amount}  \n \n 🌐 [Network](https://xrpscan.com/tx/${row.hash}) :#${row.network}\n \n📥 **Sender Address:** ${fromLabel} \n \n📤 **Receiver Address:** ${toLabel}  `;
          } else if (row.network === "ADA" || row.network === "CARDANO") {
            return `💰 Currency: ${row.tokenSymbol}  \n \n 🔀** Amount:** ${row.amount}  \n \n 🌐 [Network](https://cardanoscan.io/transaction/${row.hash}) :#${row.network}\n \n📥 **Sender Address:** ${fromLabel} \n \n📤 **Receiver Address:** ${toLabel}  `;
          } else if (row.network === "DOT") {
            return `💰 Currency: ${row.tokenSymbol}  \n \n 🔀** Amount:** ${row.amount}  \n \n 🌐 [Network](https://polkadot.subscan.io/extrinsic/${row.hash}) :#${row.network}\n \n📥 **Sender Address:** ${fromLabel} \n \n📤 **Receiver Address:** ${toLabel}  `;
          } else if (row.network === "SUI") {
            const suiHash = String(row.hash || '').split('#')[0];
            return `💰 Currency: ${row.tokenSymbol}  \n \n 🔀** Amount:** ${row.amount}  \n \n 🌐 [Network](https://suiscan.xyz/mainnet/tx/${suiHash}) :#${row.network}\n \n📥 **Sender Address:** ${fromLabel} \n \n📤 **Receiver Address:** ${toLabel}  `;
          } else if (row.network === "FIL") {
            return `💰 Currency: ${row.tokenSymbol}  \n \n 🔀** Amount:** ${row.amount}  \n \n 🌐 [Network](https://filfox.info/en/message/${row.hash}) :#${row.network}\n \n📥 **Sender Address:** ${fromLabel} \n \n📤 **Receiver Address:** ${toLabel}  `;
          } else if (row.network === "SONIC" || row.network === "S") {
            return `💰 Currency: ${row.tokenSymbol}  \n \n 🔀** Amount:** ${row.amount}  \n \n 🌐 [Network](https://sonicscan.org/tx/${row.hash}) :#${row.network}\n \n📥 **Sender Address:** ${fromLabel} \n \n📤 **Receiver Address:** ${toLabel}  `;
          }
          return `💰 Currency: ${row.tokenSymbol}  \n \n 🔀** Amount:** ${row.amount}  \n \n 🌐 **Network** :#${row.network}\n \n📥 **Sender Address:** ${fromLabel} \n \n📤 **Receiver Address:** ${toLabel}  `;
        });
      } catch (error) {
        console.error('Error processing transaction:', error?.message || error);
      }
    }
  } catch (error) {
    console.error("Database error during fetch:", error?.message || error);
  }
}
/** One-shot poll of unsent huge transfers (used by scripts / tests). */
export async function processUnsentHugeTransfers(tableName) {
  await DBConnection(tableName);
}

// Export the check function with proper error handling
export const CHeckDB = (databaseName) => {
  let isRunning = false;

  setInterval(async () => {
    if (isRunning) {
      console.log("Previous check still running, skipping this interval");
      return;
    }

    isRunning = true;
    try {
      await DBConnection(databaseName);
    } catch (error) {
      console.error("Error in DB check:", error);
    } finally {
      isRunning = false;
    }
  }, 10000);
};

async function UsdtOnBscCheck(tableName) {
  try {
    const addressBook = await getAddressBookLookupMap();
    const sql = `
        SELECT hash, \`from\`, \`to\`, amount, contract_type, tokenSymbol, fee, network
        FROM ??
        WHERE amount > 0.0000001 
        AND sent_to_telegram = 0
        AND network = 'BSC'
        AND (contract_type = ? OR contract_type = ?)
        ORDER BY ID DESC
        LIMIT 10`;

    const results = await queryAsync(sql, [
      tableName,
      USDT_BSC_CONTRACT_ENC,
      USDT_BSC_CONTRACT_PLAIN,
    ]);

    if (results.length === 0) return;

    for (const rawRow of results) {
      try {
        await processTransferRow(tableName, rawRow, addressBook, (row, fromLabel, toLabel) =>
          `💰 Currency: ${row.tokenSymbol}  \n \n 🔀** Amount:** ${row.amount}  \n \n 🌐 [Network](https://bscscan.com/tx/${row.hash}) :#${row.network}\n \n📥 **Sender Address:** ${fromLabel} \n \n📤 **Receiver Address:** ${toLabel}  `
        );
      } catch (error) {
        console.error('Error processing transaction:', error?.message || error);
      }
    }
  } catch (error) {
    console.error("Database error during fetch:", error?.message || error);
  }
}

// Export the function with interval wrapper
export const startUsdtOnBscCheck = (tableName) => {
  let isRunning = false;

  setInterval(async () => {
    if (isRunning) {
      console.log("Previous check still running, skipping this interval");
      return;
    }

    isRunning = true;
    try {
      await UsdtOnBscCheck(tableName);
    } catch (error) {
      console.error("Error in USDT BSC check:", error);
    } finally {
      isRunning = false;
    }
  }, 33000);
};

function explorerTxUrl(network, hash) {
  const h = String(hash || '');
  switch (String(network || '').toUpperCase()) {
    case 'ETH':
    case 'ERC20':
      return `https://etherscan.io/tx/${h}`;
    case 'BSC':
      return `https://bscscan.com/tx/${h}`;
    case 'ARB':
      return `https://arbiscan.io/tx/${h}`;
    case 'POL':
    case 'MATIC':
      return `https://polygonscan.com/tx/${h}`;
    case 'OP':
      return `https://optimistic.etherscan.io/tx/${h}`;
    case 'BASE':
      return `https://basescan.org/tx/${h}`;
    case 'AVAX':
      return `https://snowscan.xyz/tx/${h}`;
    default:
      return null;
  }
}

async function InputTransfersCheck(tableName = INPUT_TRANSFERS_TABLE) {
  try {
    const addressBook = await getAddressBookLookupMap();
    const sql = `
        SELECT hash, \`from\`, \`to\`, amount, contract_type, tokenSymbol, fee, network, watched_label
        FROM ??
        WHERE amount > 0.0000001
        AND sent_to_telegram = 0
        ORDER BY id DESC
        LIMIT 15`;

    const results = await queryAsync(sql, [tableName]);
    if (results.length === 0) return;

    for (const rawRow of results) {
      try {
        await processTransferRow(tableName, rawRow, addressBook, (row, fromLabel, toLabel) => {
          const hot = row.watched_label || toLabel;
          const url = explorerTxUrl(row.network, row.hash);
          const netLine = url
            ? `🌐 [Network](${url}) :#${row.network}`
            : `🌐 **Network** :#${row.network}`;
          return (
            `🚨 *INBOUND unknown sender*\n\n` +
            `💰 Currency: ${row.tokenSymbol}\n\n` +
            `🔀 **Amount:** ${row.amount}\n\n` +
            `🏷 **Hot wallet:** ${hot}\n\n` +
            `${netLine}\n\n` +
            `📥 **Sender Address:** ${fromLabel}\n\n` +
            `📤 **Receiver Address:** ${toLabel}`
          );
        });
      } catch (error) {
        console.error('[input-tx] Telegram row error:', error?.message || error);
      }
    }
  } catch (error) {
    console.error('[input-tx] Database error during Telegram drain:', error?.message || error);
  }
}

/** Drain unknown-inbound rows to Telegram (same cadence pattern as huge transfers). */
export const startInputTransfersTelegramCheck = (tableName = INPUT_TRANSFERS_TABLE) => {
  let isRunning = false;
  setInterval(async () => {
    if (isRunning) return;
    isRunning = true;
    try {
      await InputTransfersCheck(tableName);
    } catch (error) {
      console.error('[input-tx] Telegram check error:', error);
    } finally {
      isRunning = false;
    }
  }, 12000);
  console.log('[input-tx] Telegram drain started');
};
