import { db } from '../../config/database.js';
import {
  INPUT_TRANSFERS_TABLE,
  INPUT_WATCH_ADDRESSES_TABLE,
} from '../../config/tables.js';
import { decryptAddress, encryptAddress } from '../../utils/addressCrypto.js';
import { encryptHugeTransferRow } from '../../utils/transactionCrypto.js';

const queryAsync = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.query(sql, params, (err, results) => {
      if (err) reject(err);
      else resolve(results);
    });
  });

let schemaReady = null;

export async function ensureInputTxSchema() {
  if (schemaReady) return schemaReady;
  schemaReady = (async () => {
    await queryAsync(`
      CREATE TABLE IF NOT EXISTS \`${INPUT_WATCH_ADDRESSES_TABLE}\` (
        id INT AUTO_INCREMENT PRIMARY KEY,
        network VARCHAR(50) NOT NULL,
        address VARCHAR(512) NOT NULL,
        label VARCHAR(255) NOT NULL DEFAULT '',
        enabled TINYINT(1) NOT NULL DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uk_network_address (network, address(191)),
        INDEX idx_enabled_network (enabled, network)
      )`);
    await queryAsync(`
      CREATE TABLE IF NOT EXISTS \`${INPUT_TRANSFERS_TABLE}\` (
        id INT AUTO_INCREMENT PRIMARY KEY,
        hash VARCHAR(512) NOT NULL,
        amount DECIMAL(30,10) DEFAULT NULL,
        \`from\` VARCHAR(512) NOT NULL,
        \`to\` VARCHAR(512) NOT NULL,
        tokenSymbol VARCHAR(255) DEFAULT NULL,
        contract_type VARCHAR(512) DEFAULT NULL,
        fee DECIMAL(20,8) DEFAULT NULL,
        network VARCHAR(50) NOT NULL,
        watched_label VARCHAR(255) DEFAULT NULL,
        sent_to_telegram TINYINT(1) DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uk_hash (hash),
        INDEX idx_pending_telegram (sent_to_telegram, created_at DESC),
        INDEX idx_network_created (network, created_at DESC)
      )`);
    console.log(
      `[input-tx] schema ready (${INPUT_WATCH_ADDRESSES_TABLE}, ${INPUT_TRANSFERS_TABLE})`,
    );
  })().catch((err) => {
    schemaReady = null;
    throw err;
  });
  return schemaReady;
}

/**
 * @returns {Promise<Array<{ id: number, network: string, address: string, label: string }>>}
 */
export async function listEnabledWatchAddresses() {
  await ensureInputTxSchema();
  const rows = await queryAsync(
    `SELECT id, network, address, label
     FROM \`${INPUT_WATCH_ADDRESSES_TABLE}\`
     WHERE enabled = 1
     ORDER BY network, id`,
  );
  const out = [];
  for (const row of rows) {
    try {
      out.push({
        id: row.id,
        network: String(row.network || '').toUpperCase(),
        address: decryptAddress(row.address),
        label: row.label || '',
      });
    } catch (err) {
      console.warn(
        `[input-tx] Skipping undecryptable watch id=${row.id}: ${err.message}`,
      );
    }
  }
  return out;
}

/**
 * @param {{
 *   hash: string,
 *   from: string,
 *   to: string,
 *   network: string,
 *   amount: number|string,
 *   tokenSymbol?: string,
 *   contract_type?: string,
 *   fee?: number|string|null,
 *   watched_label?: string,
 * }} row
 * @returns {Promise<'inserted'|'duplicate'>}
 */
export async function insertInputTransfer(row) {
  await ensureInputTxSchema();
  const values = encryptHugeTransferRow({
    hash: row.hash,
    from: row.from,
    to: row.to,
    network: row.network,
    contract_type: row.contract_type || '',
    amount: row.amount,
    tokenSymbol: row.tokenSymbol || 'NATIVE',
    fee: row.fee ?? 0,
  });
  try {
    const result = await queryAsync(
      `INSERT INTO \`${INPUT_TRANSFERS_TABLE}\`
        (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network, watched_label, sent_to_telegram)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [...values, row.watched_label || ''],
    );
    return result.affectedRows > 0 ? 'inserted' : 'duplicate';
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return 'duplicate';
    throw err;
  }
}

export function getInputTransfersTableName() {
  return INPUT_TRANSFERS_TABLE;
}

export function getInputWatchTableName() {
  return INPUT_WATCH_ADDRESSES_TABLE;
}

/** Used only if worker needs to encrypt a new watch row (dashboard owns CRUD). */
export async function addWatchAddressPlain({ network, address, label }) {
  await ensureInputTxSchema();
  const enc = encryptAddress(String(address).trim(), network);
  await queryAsync(
    `INSERT INTO \`${INPUT_WATCH_ADDRESSES_TABLE}\` (network, address, label, enabled)
     VALUES (?, ?, ?, 1)`,
    [String(network).toUpperCase(), enc, String(label || '').trim()],
  );
}
