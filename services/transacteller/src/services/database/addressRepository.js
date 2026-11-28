import { db } from '../../config/database.js';
import {
    decryptAddress,
    encryptAddress,
    normalizeAddressForEncryption,
} from '../../utils/addressCrypto.js';
import { TABLES } from '../../config/tables.js';

const USE_TEST_TABLES = process.env.USE_TEST_ADDRESS_TABLES === 'true';

const MONITORING_TABLE = TABLES.monitoringAddresses;
const ADDRESS_BOOK_TABLE = TABLES.addressBook;

console.log(`[addresses] Monitoring table: ${MONITORING_TABLE}, address book: ${ADDRESS_BOOK_TABLE}`);

const queryAsync = (sql, params = []) =>
    new Promise((resolve, reject) => {
        db.query(sql, params, (err, results) => {
            if (err) reject(err);
            else resolve(results);
        });
    });

export function getAddressTableNames() {
    return {
        monitoringTable: MONITORING_TABLE,
        addressBookTable: ADDRESS_BOOK_TABLE,
        useTestTables: USE_TEST_TABLES,
    };
}

function decryptAddressRow(row, context = '') {
    try {
        return decryptAddress(row.address);
    } catch (err) {
        const id = row.id != null ? ` id=${row.id}` : '';
        console.warn(
            `[addresses] Skipping undecryptable row${id}${context}: ${err.message}`
        );
        return null;
    }
}

export async function getMonitoringAddressEntries(network) {
    const rows = await queryAsync(
        `SELECT id, address, network, label FROM ${MONITORING_TABLE} WHERE network = ?`,
        [network],
    );

    const entries = [];

    for (const row of rows) {
        try {
            const address = decryptAddress(row.address);
            entries.push({
                id: row.id,
                address,
                network: row.network || network,
                label: row.label || '',
            });
        } catch (err) {
            const id = row.id != null ? ` id=${row.id}` : '';
            console.warn(
                `[addresses] Skipping undecryptable row${id} network=${network}: ${err.message}`,
            );
            try {
                const { recordFailure, ensureMonitorHealthTable } = await import(
                    '../monitoring/monitorHealth.js'
                );
                await ensureMonitorHealthTable();
                await recordFailure({
                    addressId: row.id,
                    network: row.network || network,
                    checker: 'decrypt',
                    message: `Decrypt failed: ${err.message}`,
                });
            } catch (healthErr) {
                console.warn('[addresses] Could not record decrypt health:', healthErr.message);
            }
        }
    }

    return entries;
}

export async function getMonitoringAddresses(network) {
    const entries = await getMonitoringAddressEntries(network);
    return entries.map((entry) => entry.address);
}

export async function addMonitoringAddress(address, network) {
    const encryptedAddress = encryptAddress(address, network);

    try {
        await queryAsync(
            `INSERT INTO ${MONITORING_TABLE} (address, network) VALUES (?, ?)`,
            [encryptedAddress, network]
        );
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            throw new Error('This address already exists in the database');
        }
        throw err;
    }
}

export async function removeMonitoringAddress(address, network = null) {
    if (network) {
        const encryptedAddress = encryptAddress(address, network);
        const result = await queryAsync(
            `DELETE FROM ${MONITORING_TABLE} WHERE network = ? AND address = ?`,
            [network, encryptedAddress]
        );

        if (result.affectedRows === 0) {
            throw new Error('Address not found');
        }

        return result;
    }

    const networks = await queryAsync(
        `SELECT DISTINCT network FROM ${MONITORING_TABLE}`
    );

    for (const row of networks) {
        const encryptedAddress = encryptAddress(address, row.network);
        const result = await queryAsync(
            `DELETE FROM ${MONITORING_TABLE} WHERE network = ? AND address = ?`,
            [row.network, encryptedAddress]
        );

        if (result.affectedRows > 0) {
            return result;
        }
    }

    throw new Error('Address not found');
}

export async function getMonitoringAddressesGroupedByNetwork() {
    const rows = await queryAsync(
        `SELECT id, network, address FROM ${MONITORING_TABLE} ORDER BY network`
    );
    const grouped = new Map();

    for (const row of rows) {
        const address = decryptAddressRow(row, ` network=${row.network}`);
        if (!address) continue;

        if (!grouped.has(row.network)) {
            grouped.set(row.network, []);
        }
        grouped.get(row.network).push(address);
    }

    return grouped;
}

export async function getAddressesForNetwork(network) {
    return getMonitoringAddresses(network);
}

export async function getAddressBookEntries() {
    const rows = await queryAsync(
        `SELECT address, label FROM ${ADDRESS_BOOK_TABLE} ORDER BY label`
    );

    const entries = [];

    for (const row of rows) {
        try {
            entries.push({
                address: decryptAddress(row.address),
                label: row.label,
            });
        } catch (err) {
            const id = row.id != null ? ` id=${row.id}` : '';
            console.warn(
                `[addresses] Skipping address book row${id} (${row.label}): ${err.message}`
            );
        }
    }

    return entries;
}

export async function getAddressBookLookupMap() {
    const entries = await getAddressBookEntries();
    const lookup = {};

    for (const entry of entries) {
        lookup[normalizeAddressForEncryption(entry.address, 'addressbook')] = entry.label;
    }

    return lookup;
}

export async function addAddressBookEntry(address, label) {
    const encryptedAddress = encryptAddress(address, 'addressbook');

    try {
        await queryAsync(
            `INSERT INTO ${ADDRESS_BOOK_TABLE} (address, label) VALUES (?, ?)`,
            [encryptedAddress, label]
        );
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            throw new Error('This address already exists in the address book');
        }
        throw err;
    }
}

export async function removeAddressBookEntry(address) {
    const encryptedAddress = encryptAddress(address, 'addressbook');
    const result = await queryAsync(
        `DELETE FROM ${ADDRESS_BOOK_TABLE} WHERE address = ?`,
        [encryptedAddress]
    );

    if (result.affectedRows === 0) {
        throw new Error('Address not found in address book');
    }

    return result;
}
