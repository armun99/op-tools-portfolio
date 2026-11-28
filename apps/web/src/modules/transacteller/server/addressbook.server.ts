import { decryptAddress, encryptAddress } from "@op-tools/shared-crypto";
import type { ResultSetHeader } from "mysql2/promise";
import { maskAddress, type AddressBookRow } from "../constants";
import { getAddressBookTableName, query } from "./db.server";
import { loadMonorepoEnv } from "./env.server";

const ADDRESS_BOOK_CONTEXT = "addressbook";

function toPublicRow(encryptedAddress: string, plainAddress: string, label: string): AddressBookRow {
  return {
    rowKey: encryptedAddress,
    address: maskAddress(plainAddress),
    label,
  };
}

function decryptRow(row: { address: string; label: string }): AddressBookRow | null {
  try {
    loadMonorepoEnv();
    const plain = decryptAddress(row.address);
    return toPublicRow(row.address, plain, row.label);
  } catch {
    return null;
  }
}

export async function listAddressBookEntries(): Promise<AddressBookRow[]> {
  loadMonorepoEnv();
  const tbl = getAddressBookTableName();
  const rows = await query<Array<{ address: string; label: string }>>(
    `SELECT address, label FROM \`${tbl}\` ORDER BY label`,
  );
  return rows.map(decryptRow).filter((r): r is AddressBookRow => r !== null);
}

export async function addAddressBookEntry(address: string, label: string) {
  loadMonorepoEnv();
  const trimmedAddress = address.trim();
  const trimmedLabel = label.trim();
  if (!trimmedAddress) throw new Error("Address cannot be empty");
  if (!trimmedLabel) throw new Error("Label cannot be empty");

  const encrypted = encryptAddress(trimmedAddress, ADDRESS_BOOK_CONTEXT);
  const tbl = getAddressBookTableName();

  try {
    await query<ResultSetHeader>(
      `INSERT INTO \`${tbl}\` (address, label) VALUES (?, ?)`,
      [encrypted, trimmedLabel],
    );
    return toPublicRow(encrypted, trimmedAddress, trimmedLabel);
  } catch (err: unknown) {
    const code = (err as { code?: string }).code;
    if (code === "ER_DUP_ENTRY") {
      throw new Error("This address is already in the address book");
    }
    throw err;
  }
}

export async function updateAddressBookLabelByKey(rowKey: string, label: string) {
  loadMonorepoEnv();
  const trimmedLabel = label.trim();
  if (!trimmedLabel) throw new Error("Label cannot be empty");
  if (!rowKey) throw new Error("Invalid record id");

  const tbl = getAddressBookTableName();
  const result = await query<ResultSetHeader>(
    `UPDATE \`${tbl}\` SET label = ? WHERE address = ?`,
    [trimmedLabel, rowKey],
  );

  if (result.affectedRows === 0) {
    throw new Error("Record not found");
  }

  const rows = await query<Array<{ address: string; label: string }>>(
    `SELECT address, label FROM \`${tbl}\` WHERE address = ?`,
    [rowKey],
  );

  const row = decryptRow(rows[0]);
  if (!row) throw new Error("Failed to read record");
  return row;
}

export async function updateAddressBookAddressByKey(rowKey: string, address: string) {
  loadMonorepoEnv();
  if (!rowKey) throw new Error("Invalid record id");

  const trimmed = address.trim();
  if (!trimmed) throw new Error("Address cannot be empty");

  const encrypted = encryptAddress(trimmed, ADDRESS_BOOK_CONTEXT);
  const tbl = getAddressBookTableName();

  try {
    const result = await query<ResultSetHeader>(
      `UPDATE \`${tbl}\` SET address = ? WHERE address = ?`,
      [encrypted, rowKey],
    );

    if (result.affectedRows === 0) {
      throw new Error("Record not found");
    }
  } catch (err: unknown) {
    const code = (err as { code?: string }).code;
    if (code === "ER_DUP_ENTRY") {
      throw new Error("This address is already in the address book");
    }
    throw err;
  }

  const rows = await query<Array<{ address: string; label: string }>>(
    `SELECT address, label FROM \`${tbl}\` WHERE address = ?`,
    [encrypted],
  );

  const row = decryptRow(rows[0]);
  if (!row) throw new Error("Failed to read record");
  return row;
}

export async function removeAddressBookEntryByKey(rowKey: string) {
  loadMonorepoEnv();
  if (!rowKey) throw new Error("Invalid record id");

  const tbl = getAddressBookTableName();
  const result = await query<ResultSetHeader>(`DELETE FROM \`${tbl}\` WHERE address = ?`, [rowKey]);

  if (result.affectedRows === 0) {
    throw new Error("Record not found");
  }

  return { rowKey };
}
