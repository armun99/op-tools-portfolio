import axios from 'axios';
import { bech32 } from 'bech32';
import { HUGE_TRANSFERS_TABLE, TRANSFER_LIMITS_TABLE } from '../../config/tables.js';
import { db } from '../../config/database.js';
import { getMonitoringAddresses } from '../database/addressRepository.js';
import { forEachMonitoredAddress, startMonitorLoop } from '../monitoring/monitorRunner.js';
import { encryptHash, encryptTxParty, encryptHugeTransferRow } from '../../utils/transactionCrypto.js';

const API_URL = 'https://api.cardanoscan.io/api/v1/transaction/list';
const apiKey = process.env.CARDANO_API_KEY || '';

/** Bech32 (addr1…/stake1…) → hex. Cardanoscan /transaction/list requires hex now. */
export function cardanoAddressToHex(address) {
  if (!address) return '';
  const trimmed = String(address).trim();
  if (/^[0-9a-f]+$/i.test(trimmed)) return trimmed.toLowerCase();

  const decoded = bech32.decode(trimmed, 1000);
  return Buffer.from(bech32.fromWords(decoded.words)).toString('hex');
}

/** Hex → bech32 for nicer storage/Telegram labels. */
export function cardanoHexToBech32(hex) {
  if (!hex) return '';
  const trimmed = String(hex).trim();
  if (!/^[0-9a-f]+$/i.test(trimmed)) return trimmed;

  const bytes = Buffer.from(trimmed.toLowerCase(), 'hex');
  if (bytes.length === 0) return trimmed;

  const header = bytes[0];
  const type = header >> 4;
  const networkId = header & 0x0f;
  const prefix =
    type >= 14
      ? networkId === 0
        ? 'stake_test'
        : 'stake'
      : networkId === 0
        ? 'addr_test'
        : 'addr';

  return bech32.encode(prefix, bech32.toWords(bytes), 1000);
}

function normalizeCardanoAddress(address) {
  try {
    return cardanoAddressToHex(address);
  } catch {
    return String(address || '').trim().toLowerCase();
  }
}

function addressesMatch(a, b) {
  return normalizeCardanoAddress(a) === normalizeCardanoAddress(b);
}

function displayAddress(address, fallbackBech32) {
  try {
    if (/^[0-9a-f]+$/i.test(String(address || '').trim())) {
      return cardanoHexToBech32(address);
    }
    return address || fallbackBech32 || '';
  } catch {
    return address || fallbackBech32 || '';
  }
}

async function fetchAdaLimit() {
  return new Promise((resolve, reject) => {
    db.query(`SELECT limit_value FROM ${TRANSFER_LIMITS_TABLE} WHERE symbol = ?`, ['ADA'], (err, results) => {
      if (err) {
        reject(err);
      } else if (results.length === 0) {
        resolve(100);
      } else {
        resolve(results[0].limit_value);
      }
    });
  });
}

async function getCardanoAddresses() {
  return getMonitoringAddresses('ADA');
}

async function processAddressesWithDelay(adaLimit) {
  await forEachMonitoredAddress(
        { network: 'ADA', checker: 'ada', delayMs: 1500, concurrency: 2 },
        async (address) => {
      await GetCardanoTransactions(address, adaLimit);
    },
  );
}

async function startMonitoring() {
  try {
    const adaLimit = await fetchAdaLimit();
    await processAddressesWithDelay(adaLimit);
  } catch (error) {
    console.error('Error in Cardano monitoring cycle:', error);
  }
}

async function GetCardanoTransactions(address, adaLimit) {
  let addressHex;
  try {
    addressHex = cardanoAddressToHex(address);
  } catch (err) {
    console.error(`[CARDANO] Invalid address format for ${address}:`, err.message);
    throw err;
  }

  try {
    const response = await axios.get(API_URL, {
      headers: {
        apiKey: apiKey,
      },
      params: {
        address: addressHex,
        pageNo: 1,
        limit: 20,
      },
    });

    if (!response.data) {
      console.error('[CARDANO] API Error for address', address, ': No data returned');
      return;
    }

    const transactions = response.data.transactions;

    if (!Array.isArray(transactions)) {
      console.error(
        '[CARDANO] Transactions is not an array for address',
        address,
        '. Got:',
        typeof transactions,
        transactions,
      );
      return;
    }

    if (transactions.length === 0) {
      return;
    }

    for (const transaction of transactions) {
      saveTransaction(transaction, address, adaLimit);
    }
  } catch (err) {
    const details = err.response?.data || err.message;
    console.error('[CARDANO] Error fetching transactions for address', address, ':', details);
    throw err;
  }
}

function saveTransaction(transaction, currentAddress, adaLimit) {
  const isOutgoing = transaction.inputs?.some((input) => addressesMatch(input.address, currentAddress));

  if (!isOutgoing) {
    return;
  }

  const totalOutputValue =
    transaction.outputs
      ?.filter((output) => !addressesMatch(output.address, currentAddress))
      .reduce((sum, output) => sum + parseFloat(output.value || 0), 0) || 0;

  const realValue = totalOutputValue / 1000000;
  if (realValue <= 0) {
    return;
  }

  const fee = parseFloat(transaction.fees ?? transaction.fee ?? 1) / 1000000;
  const tokenSymbol = 'ADA';
  const contract_type = 'none';
  const network = 'CARDANO';

  const fromAddress = currentAddress;
  const rawTo =
    transaction.outputs?.find((output) => !addressesMatch(output.address, currentAddress))?.address ||
    transaction.outputs?.[0]?.address ||
    '';
  const toAddress = displayAddress(rawTo, rawTo);

  if (realValue > adaLimit) {
    const sql = `
      INSERT INTO ${HUGE_TRANSFERS_TABLE} (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `;
    db.query(
      sql,
      encryptHugeTransferRow({
        hash: transaction.hash,
        from: fromAddress,
        to: toAddress,
        network,
        contract_type,
        amount: realValue,
        tokenSymbol,
        fee,
      }),
      (err, result) => {
        if (err) {
          console.error('[CARDANO] Database error during insert Cardano transaction into hugetransfers:', err.message);
          return;
        }
      },
    );
  } else if (realValue > 0.01) {
    const normalsql = `
      INSERT INTO cardano (hash, fromAddress, toAddress, value, tokenSymbol, fee)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    db.query(
      normalsql,
      [
        encryptHash(transaction.hash),
        encryptTxParty(fromAddress, network),
        encryptTxParty(toAddress, network),
        realValue,
        tokenSymbol,
        fee,
      ],
      (err) => {
        if (err) {
          console.error('[CARDANO] Database error during insert Cardano transaction into cardano table:', err.message);
        }
      },
    );
  }
}

export const initCardanoTX = (gapMs = 30000) => {
    startMonitorLoop({
        name: 'ADA',
        run: startMonitoring,
        gapMs,
        initialDelayMs: 18000,
    });
};
