import { decryptAddress, encryptAddress } from "@op-tools/shared-crypto";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import {
  INPUT_TX_NETWORKS,
  maskAddress,
  normalizeNetwork,
  type InputTransferRow,
  type InputWatchAddressRow,
} from "../constants";
import { loadMonorepoEnv } from "./env.server";
import { query } from "./db.server";

function useTestTables() {
  return process.env.USE_TEST_ADDRESS_TABLES === "true";
}

export function getInputWatchTableName() {
  loadMonorepoEnv();
  return useTestTables()
    ? "transacteller_input_watch_addresses_test"
    : "transacteller_input_watch_addresses";
}

export function getInputTransfersTableName() {
  loadMonorepoEnv();
  return useTestTables()
    ? "transacteller_input_transfers_test"
    : "transacteller_input_transfers";
}

async function ensureInputTxTables() {
  const watch = getInputWatchTableName();
  const transfers = getInputTransfersTableName();
  await query(`
    CREATE TABLE IF NOT EXISTS \`${watch}\` (
      id INT AUTO_INCREMENT PRIMARY KEY,
      network VARCHAR(50) NOT NULL,
      address VARCHAR(512) NOT NULL,
      label VARCHAR(255) NOT NULL DEFAULT '',
      enabled TINYINT(1) NOT NULL DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uk_network_address (network, address(191)),
      INDEX idx_enabled_network (enabled, network)
    )`);
  await query(`
    CREATE TABLE IF NOT EXISTS \`${transfers}\` (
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
}

function assertInputNetwork(network: string): string {
  const n = normalizeNetwork(network);
  if (!(INPUT_TX_NETWORKS as readonly string[]).includes(n)) {
    throw new Error(`Network must be one of: ${INPUT_TX_NETWORKS.join(", ")}`);
  }
  return n;
}

function assertEvmAddress(address: string) {
  const trimmed = address.trim();
  if (!/^0x[a-fA-F0-9]{40}$/.test(trimmed)) {
    throw new Error("Enter a valid EVM address (0x + 40 hex chars)");
  }
  return trimmed;
}

function tryDecryptParty(value: string): string {
  try {
    return decryptAddress(value);
  } catch {
    return value;
  }
}

export async function listInputWatchAddresses(): Promise<InputWatchAddressRow[]> {
  await ensureInputTxTables();
  const tbl = getInputWatchTableName();
  const rows = await query<
    Array<{ id: number; network: string; address: string; label: string; enabled: number }>
  >(`SELECT id, network, address, label, enabled FROM \`${tbl}\` ORDER BY network, label, id DESC`);

  const out: InputWatchAddressRow[] = [];
  for (const row of rows) {
    try {
      const plain = decryptAddress(row.address);
      out.push({
        id: row.id,
        network: row.network,
        label: row.label || "",
        address: maskAddress(plain),
        enabled: Boolean(row.enabled),
      });
    } catch {
      /* skip */
    }
  }
  return out;
}

export async function addInputWatchAddress(address: string, network: string, label: string) {
  await ensureInputTxTables();
  const net = assertInputNetwork(network);
  const addr = assertEvmAddress(address);
  const lbl = label.trim();
  if (!lbl) throw new Error("Name is required");

  const tbl = getInputWatchTableName();
  const enc = encryptAddress(addr, net);
  try {
    const result = await query<ResultSetHeader>(
      `INSERT INTO \`${tbl}\` (network, address, label, enabled) VALUES (?, ?, ?, 1)`,
      [net, enc, lbl],
    );
    return { id: result.insertId };
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === "ER_DUP_ENTRY") {
      throw new Error("This address is already on the input watchlist for that network");
    }
    throw err;
  }
}

export async function updateInputWatchAddress(
  id: number,
  updates: { label?: string; enabled?: boolean },
) {
  await ensureInputTxTables();
  const tbl = getInputWatchTableName();
  const fields: string[] = [];
  const params: unknown[] = [];
  if (updates.label !== undefined) {
    const lbl = updates.label.trim();
    if (!lbl) throw new Error("Name is required");
    fields.push("label = ?");
    params.push(lbl);
  }
  if (updates.enabled !== undefined) {
    fields.push("enabled = ?");
    params.push(updates.enabled ? 1 : 0);
  }
  if (!fields.length) throw new Error("Nothing to update");
  params.push(id);
  const result = await query<ResultSetHeader>(
    `UPDATE \`${tbl}\` SET ${fields.join(", ")} WHERE id = ?`,
    params,
  );
  if (result.affectedRows === 0) throw new Error("Watch address not found");
  return { ok: true };
}

export async function deleteInputWatchAddress(id: number) {
  await ensureInputTxTables();
  const tbl = getInputWatchTableName();
  const result = await query<ResultSetHeader>(`DELETE FROM \`${tbl}\` WHERE id = ?`, [id]);
  if (result.affectedRows === 0) throw new Error("Watch address not found");
  return { ok: true };
}

export async function listInputTransfers(opts: {
  limit?: number;
  network?: string;
}): Promise<InputTransferRow[]> {
  await ensureInputTxTables();
  const tbl = getInputTransfersTableName();
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  const net = opts.network ? normalizeNetwork(opts.network) : null;

  type Row = RowDataPacket & {
    id: number;
    hash: string;
    from: string;
    to: string;
    amount: string | number;
    tokenSymbol: string | null;
    network: string;
    watched_label: string | null;
    sent_to_telegram: number;
    created_at: Date | string;
  };

  const rows = net
    ? await query<Row[]>(
        `SELECT id, hash, \`from\`, \`to\`, amount, tokenSymbol, network, watched_label, sent_to_telegram, created_at
         FROM \`${tbl}\` WHERE network = ? ORDER BY id DESC LIMIT ?`,
        [net, limit],
      )
    : await query<Row[]>(
        `SELECT id, hash, \`from\`, \`to\`, amount, tokenSymbol, network, watched_label, sent_to_telegram, created_at
         FROM \`${tbl}\` ORDER BY id DESC LIMIT ?`,
        [limit],
      );

  return rows.map((row) => {
    const fromPlain = tryDecryptParty(row.from);
    const toPlain = tryDecryptParty(row.to);
    // Prefer decrypting party-style; tx hashes use enc:v1 sensitive format — show shortened if encrypted
    let hashPlain = String(row.hash || "");
    if (hashPlain.startsWith("enc:")) {
      hashPlain = `${hashPlain.slice(0, 18)}…`;
    }
    const created =
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at ?? "");
    return {
      id: row.id,
      hash: hashPlain,
      from: maskAddress(fromPlain),
      to: maskAddress(toPlain),
      amount: String(row.amount ?? ""),
      tokenSymbol: row.tokenSymbol || "NATIVE",
      network: row.network,
      watchedLabel: row.watched_label || "",
      sentToTelegram: Boolean(row.sent_to_telegram),
      createdAt: created,
    };
  });
}
