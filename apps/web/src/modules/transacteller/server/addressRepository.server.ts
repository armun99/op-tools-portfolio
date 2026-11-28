import { decryptAddress, encryptAddress } from "@op-tools/shared-crypto";
import type { ResultSetHeader } from "mysql2/promise";
import {
  maskAddress,
  normalizeNetwork,
  type MonitoringAddressRow,
} from "../constants";
import { loadMonorepoEnv } from "./env.server";

type DbQuery = <T>(sql: string, params?: unknown[]) => Promise<T>;

const labelColumnEnsured = new Set<string>();

async function ensureLabelColumn(query: DbQuery, tableName: string) {
  if (labelColumnEnsured.has(tableName)) return;

  const rows = await query<Array<{ COLUMN_NAME: string }>>(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = 'label'`,
    [tableName],
  );

  if (rows.length === 0) {
    try {
      await query(
        `ALTER TABLE \`${tableName}\` ADD COLUMN label VARCHAR(255) NOT NULL DEFAULT '' AFTER network`,
      );
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === "ER_DUP_FIELDNAME") {
        labelColumnEnsured.add(tableName);
        return;
      }
      throw new Error(
        `Could not add "label" column to ${tableName}. Run this in phpMyAdmin: ALTER TABLE \`${tableName}\` ADD COLUMN label VARCHAR(255) NOT NULL DEFAULT '' AFTER network`,
      );
    }
  }

  labelColumnEnsured.add(tableName);
}

function toPublicRow(
  id: number,
  network: string,
  plainAddress: string,
  label: string,
): MonitoringAddressRow {
  return {
    id,
    label: label.trim(),
    network,
    address: maskAddress(plainAddress),
  };
}

function decryptRow(row: {
  id: number;
  address: string;
  network: string;
  label?: string | null;
}): MonitoringAddressRow | null {
  try {
    loadMonorepoEnv();
    const plain = decryptAddress(row.address);
    return toPublicRow(row.id, row.network, plain, row.label ?? "");
  } catch {
    return null;
  }
}

export function createAddressRepository(query: DbQuery, getTableName: () => string) {
  async function tableName() {
    const tbl = getTableName();
    await ensureLabelColumn(query, tbl);
    return tbl;
  }

  return {
    async listMonitoringAddresses(network?: string): Promise<MonitoringAddressRow[]> {
      loadMonorepoEnv();
      const tbl = await tableName();
      const rows = network
        ? await query<Array<{ id: number; address: string; network: string; label: string }>>(
            `SELECT id, label, address, network FROM \`${tbl}\` WHERE network = ? ORDER BY label, id DESC`,
            [network],
          )
        : await query<Array<{ id: number; address: string; network: string; label: string }>>(
            `SELECT id, label, address, network FROM \`${tbl}\` ORDER BY network, label, id DESC`,
          );

      return rows.map(decryptRow).filter((r): r is MonitoringAddressRow => r !== null);
    },

    async addMonitoringAddress(address: string, network: string, label: string) {
      loadMonorepoEnv();
      const trimmed = address.trim();
      const trimmedLabel = label.trim();
      const normalizedNetwork = normalizeNetwork(network);
      if (!trimmed) throw new Error("Address cannot be empty");
      if (!trimmedLabel) throw new Error("Name cannot be empty");
      if (!normalizedNetwork) throw new Error("Network cannot be empty");

      const encrypted = encryptAddress(trimmed, normalizedNetwork);
      const tbl = await tableName();

      try {
        const result = await query<ResultSetHeader>(
          `INSERT INTO \`${tbl}\` (address, network, label) VALUES (?, ?, ?)`,
          [encrypted, normalizedNetwork, trimmedLabel],
        );
        return toPublicRow(result.insertId, normalizedNetwork, trimmed, trimmedLabel);
      } catch (err: unknown) {
        const code = (err as { code?: string }).code;
        if (code === "ER_DUP_ENTRY") {
          throw new Error("This address is already in the database");
        }
        throw err;
      }
    },

    async removeMonitoringAddressById(id: number) {
      loadMonorepoEnv();
      if (!Number.isInteger(id) || id <= 0) {
        throw new Error("Invalid address id");
      }

      const tbl = await tableName();
      const result = await query<ResultSetHeader>(`DELETE FROM \`${tbl}\` WHERE id = ?`, [id]);

      if (result.affectedRows === 0) {
        throw new Error("Address not found");
      }

      return { id };
    },

    async updateMonitoringAddressById(
      id: number,
      updates: { address?: string; label?: string },
    ) {
      loadMonorepoEnv();
      if (!Number.isInteger(id) || id <= 0) {
        throw new Error("Invalid address id");
      }

      const trimmedAddress = updates.address?.trim();
      const trimmedLabel = updates.label?.trim();

      if (trimmedAddress !== undefined && !trimmedAddress) {
        throw new Error("Address cannot be empty");
      }
      if (trimmedLabel !== undefined && !trimmedLabel) {
        throw new Error("Name cannot be empty");
      }
      if (trimmedAddress === undefined && trimmedLabel === undefined) {
        throw new Error("Nothing to update");
      }

      const tbl = await tableName();
      const rows = await query<Array<{ network: string; label: string; address: string }>>(
        `SELECT network, label, address FROM \`${tbl}\` WHERE id = ?`,
        [id],
      );

      if (rows.length === 0) {
        throw new Error("Address not found");
      }

      const network = rows[0].network;
      const nextLabel = trimmedLabel ?? rows[0].label ?? "";

      if (trimmedAddress !== undefined) {
        const encrypted = encryptAddress(trimmedAddress, network);

        try {
          const result = await query<ResultSetHeader>(
            `UPDATE \`${tbl}\` SET address = ?, label = ? WHERE id = ?`,
            [encrypted, nextLabel, id],
          );

          if (result.affectedRows === 0) {
            throw new Error("Address not found");
          }

          return toPublicRow(id, network, trimmedAddress, nextLabel);
        } catch (err: unknown) {
          const code = (err as { code?: string }).code;
          if (code === "ER_DUP_ENTRY") {
            throw new Error("This address is already in the database");
          }
          throw err;
        }
      }

      const result = await query<ResultSetHeader>(
        `UPDATE \`${tbl}\` SET label = ? WHERE id = ?`,
        [nextLabel, id],
      );

      if (result.affectedRows === 0) {
        throw new Error("Address not found");
      }

      const plain = decryptAddress(rows[0].address);
      return toPublicRow(id, network, plain, nextLabel);
    },
  };
}
