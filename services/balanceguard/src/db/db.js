import '../bootstrap/loadEnv.js';
import mysql from 'mysql2/promise';
import { config } from './config/config.js';
import { decryptAddress, encryptAddress } from '../utils/addressCrypto.js';
import { getMonitorTableColumns, normalizeMonitorRow } from './monitorColumns.js';

function walletTable() {
    return process.env.BALANCEGUARD_WALLET_TABLE || 'wallet_addresses';
}

function limitsTable() {
    return process.env.BALANCEGUARD_LIMITS_TABLE || 'currency_limits';
}

function monitorsTable() {
    return process.env.BALANCEGUARD_MONITORS_TABLE || 'balanceguard_monitors';
}

const database = mysql.createPool(config.database);

function rowWithDecryptedAddress(row) {
    if (!row) return null;
    try {
        return { ...row, address: decryptAddress(row.address) };
    } catch (err) {
        const label = row.name ?? row.label ?? row.id;
        console.error(`[balanceguard/db] Failed to decrypt ${label}:`, err.message);
        return null;
    }
}

function rowWithDecryptedMonitor(row) {
    if (!row) return null;
    try {
        const normalized = normalizeMonitorRow(row);
        return {
            ...normalized,
            address: decryptAddress(normalized.address),
        };
    } catch (err) {
        console.error(`[balanceguard/db] Failed to decrypt monitor #${row.id}:`, err.message);
        return null;
    }
}

const MONITOR_COLUMNS = [
    { name: 'label', ddl: "VARCHAR(100) NOT NULL DEFAULT ''" },
    { name: 'network', ddl: "VARCHAR(20) NOT NULL DEFAULT ''" },
    { name: 'address', ddl: 'TEXT NULL' },
    { name: 'asset_type', ddl: "ENUM('native', 'token') NOT NULL DEFAULT 'native'" },
    { name: 'contract_address', ddl: 'VARCHAR(128) NULL' },
    { name: 'symbol', ddl: "VARCHAR(50) NOT NULL DEFAULT ''" },
    { name: 'decimals', ddl: 'INT NULL DEFAULT 18' },
    { name: 'limit_value', ddl: 'DECIMAL(65,18) NOT NULL DEFAULT 0' },
    { name: 'checker_key', ddl: 'VARCHAR(40) NULL' },
    { name: 'cycle_ms', ddl: 'INT NOT NULL DEFAULT 300000' },
    { name: 'is_active', ddl: 'TINYINT(1) NOT NULL DEFAULT 1' },
    { name: 'threshold', ddl: 'DECIMAL(65,18) NOT NULL DEFAULT 0' },
    { name: 'poll_interval_ms', ddl: 'INT NOT NULL DEFAULT 300000' },
    { name: 'enabled', ddl: 'TINYINT(1) NOT NULL DEFAULT 1' },
    { name: 'created_at', ddl: 'TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP' },
];

async function ensureMonitorTableColumns(tableName) {
    const [existing] = await database.query(
        `SELECT COLUMN_NAME FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
        [tableName],
    );

    if (!existing.length) return;

    const existingSet = new Set(existing.map((row) => row.COLUMN_NAME));

    for (const column of MONITOR_COLUMNS) {
        if (!existingSet.has(column.name)) {
            await database.query(
                `ALTER TABLE \`${tableName}\` ADD COLUMN \`${column.name}\` ${column.ddl}`,
            );
            console.log(`[balanceguard/db] Added missing column ${tableName}.${column.name}`);
        }
    }
}

async function normalizeMonitorAssetColumn(tableName) {
    const [existing] = await database.query(
        `SELECT COLUMN_NAME FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
        [tableName],
    );

    const existingSet = new Set(existing.map((row) => row.COLUMN_NAME));
    const hasAsset = existingSet.has('asset');
    const hasAssetType = existingSet.has('asset_type');

    if (hasAsset && !hasAssetType) {
        await database.query(
            `ALTER TABLE \`${tableName}\`
             CHANGE COLUMN \`asset\` \`asset_type\` ENUM('native', 'token') NOT NULL DEFAULT 'native'`,
        );
        console.log(`[balanceguard/db] Renamed ${tableName}.asset -> asset_type`);
        return;
    }

    if (hasAsset && hasAssetType) {
        await database.query(
            `UPDATE \`${tableName}\`
             SET asset_type = asset
             WHERE asset IS NOT NULL AND (asset_type IS NULL OR asset_type = '')`,
        );
        await database.query(`ALTER TABLE \`${tableName}\` DROP COLUMN \`asset\``);
        console.log(`[balanceguard/db] Dropped legacy column ${tableName}.asset`);
    }
}

async function syncMonitorLegacyColumns(tableName) {
    const [existing] = await database.query(
        `SELECT COLUMN_NAME FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
        [tableName],
    );
    const existingSet = new Set(existing.map((row) => row.COLUMN_NAME));

    if (existingSet.has('threshold') && existingSet.has('limit_value')) {
        await database.query(
            `UPDATE \`${tableName}\`
             SET threshold = limit_value
             WHERE (threshold IS NULL OR threshold = 0) AND limit_value IS NOT NULL AND limit_value > 0`,
        );
        await database.query(
            `UPDATE \`${tableName}\`
             SET limit_value = threshold
             WHERE (limit_value IS NULL OR limit_value = 0) AND threshold IS NOT NULL AND threshold > 0`,
        );
    }

    if (existingSet.has('poll_interval_ms') && existingSet.has('cycle_ms')) {
        await database.query(
            `UPDATE \`${tableName}\`
             SET poll_interval_ms = cycle_ms
             WHERE (poll_interval_ms IS NULL OR poll_interval_ms = 0) AND cycle_ms IS NOT NULL`,
        );
        await database.query(
            `UPDATE \`${tableName}\`
             SET cycle_ms = poll_interval_ms
             WHERE (cycle_ms IS NULL OR cycle_ms = 0) AND poll_interval_ms IS NOT NULL`,
        );
    }

    if (existingSet.has('enabled') && existingSet.has('is_active')) {
        await database.query(
            `UPDATE \`${tableName}\` SET enabled = is_active WHERE enabled IS NULL`,
        );
        await database.query(
            `UPDATE \`${tableName}\` SET is_active = enabled WHERE is_active IS NULL`,
        );
    }

    if (existingSet.has('symbol')) {
        await database.query(
            `ALTER TABLE \`${tableName}\` MODIFY COLUMN \`symbol\` VARCHAR(50) NOT NULL DEFAULT ''`,
        );
    }
}

// Create tables for wallet addresses and limits
const initDatabase = async () => {
    try {
        const wallets = walletTable();
        const limits = limitsTable();

        await database.query(`
            CREATE TABLE IF NOT EXISTS \`${wallets}\` (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(50) NOT NULL UNIQUE,
                network VARCHAR(20) NOT NULL,
                address TEXT NOT NULL
            )
        `);

        await database.query(`
            CREATE TABLE IF NOT EXISTS \`${limits}\` (
                id INT AUTO_INCREMENT PRIMARY KEY,
                currency VARCHAR(50) NOT NULL UNIQUE,
                limit_value DECIMAL(65,18) NOT NULL
            )
        `);

        const monitors = monitorsTable();
        await database.query(`
            CREATE TABLE IF NOT EXISTS \`${monitors}\` (
                id INT AUTO_INCREMENT PRIMARY KEY,
                label VARCHAR(80) NOT NULL,
                network VARCHAR(20) NOT NULL,
                address TEXT NOT NULL,
                asset_type ENUM('native', 'token') NOT NULL DEFAULT 'native',
                contract_address VARCHAR(128) NULL,
                decimals INT NULL DEFAULT 18,
                limit_value DECIMAL(65,18) NOT NULL DEFAULT 0,
                checker_key VARCHAR(40) NULL,
                cycle_ms INT NOT NULL DEFAULT 300000,
                is_active TINYINT(1) NOT NULL DEFAULT 1,
                symbol VARCHAR(50) NOT NULL DEFAULT '',
                threshold DECIMAL(65,18) NOT NULL DEFAULT 0,
                poll_interval_ms INT NOT NULL DEFAULT 300000,
                enabled TINYINT(1) NOT NULL DEFAULT 1,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_network_enabled (network, enabled),
                INDEX idx_network_active (network, is_active)
            )
        `);

        await ensureMonitorTableColumns(monitors);
        await normalizeMonitorAssetColumn(monitors);
        await syncMonitorLegacyColumns(monitors);

        // Insert initial currency limits
        const seedLimits = [
            ['USDT-TRX', 10000],
            ['SHIBA', 3000000],
            ['CAKE', 100],
            ['BNB-H', 1],
            ['BABYDOGE', 500000],
            ['BNB-FEE', 0.2],
            ['PEPE', 500000],
            ['ETH-H', 0.5],
            ['USDT-ETH', 3000],
            ['ETH-FEE', 0.1],
            ['TRX', 10000],
            ['BTT', 1000000],
            ['TRX-FEE', 3000],
            ['SOL', 4],
            ['TON', 200],
            ['CATIZEN', 3000],
            ['HAMSTR', 40000],
            ['DOGS', 2500000],
            ['NOTCOIN', 300000],
            ['RBTC', 200000000],
            ['X', 2000],
            ['USDT-TON', 2000],
            ['USDT-ARB', 3000],
            ['ARBITRUME', 1000],
            ['MATIC', 300],
            ['USDT-MATIC', 2000],
            ['SONIC', 3000],
            ['SUI', 200],
            ['XRP', 200],
            ['USDT-BNB', 3000]
        ];

        // Insert initial wallet addresses
        const walletAddresses = [
            ['TRX-H', 'TRX', 'TSmFUFCFt6ZuqgFNDG7HTBaSMDzPihCGFM'],
            ['BNB-H', 'BNB', '0xe4FB46B495A859C864907b3053DC1ef6094bF122'],
            ['ETH-H', 'ETH', '0xdEC723FFD070d8896482b1caE15F1fB295b91c2c'],
            ['SOL-H', 'SOL', '9uq8arGk62WvkqPUSHyymJvLWQAUYSdjcvkS2c6rdu5B'],
            ['TON-H1', 'TON', 'UQCXMfLHqUFFft1Yb2o2ax862iofNPnF_l4U2JByM-nRKLbC'],
            ['TON-H2', 'TON', 'UQD2FXQ479dnUK_Keg4FxTDYMn8Drf2QyghwMJKfO4Qj__N-'],
            ['TON-H3', 'TON', 'UQCC_mFH94cDlv4646XncwQEub4BWztG57Aoam1IynCLBjgt'],
            ['ARB-H', 'ARB', '0xC3eE39A29E5Cca63324a8ea1137d895514810E03'],
            ['MATIC-H', 'MATIC', '0x25164C8e19BEFabD4eB8D3B5855E6b725Ee658E7'],
            ['SONIC-H', 'SONIC', '0x0B6D907f5cB2DE0566e12dff2A065ec462c0e4A4'],
            ['SUI-H', 'SUI', '0x5fc8c115e7ecb7d83ea218c3eb74a1e8fa9fdd2f449da35c5e84d94571b9690e'],
            ['XRP-H', 'XRP', 'r37zRfdC1iJJoE4Sd8iLiJPpsMjzcPQvVF'],
            ['TRX-FS', 'TRX', 'TDUY9DzuNpyXKuYG1qDxzhdkGmECVMdm3T'],
            ['TRX-FT', 'TRX', 'TEyhJLNTdA9mQdQ2ADCgYGLDaK1ucJ38BJ'],
            ['TRX-FO', 'TRX', 'TTaHfKqhUSbPLR6PjkXZCrevkCj19p4FUN']
        ];

        // Insert limits if they don't exist
        for (const [currency, value] of seedLimits) {
            await database.query(
                `INSERT IGNORE INTO \`${limitsTable()}\` (currency, limit_value) VALUES (?, ?)`,
                [currency, value]
            );
        }

        // Insert wallet addresses if they don't exist
        for (const [name, network, address] of walletAddresses) {
            const stored = encryptAddress(address, network);
            await database.query(
                `INSERT IGNORE INTO \`${walletTable()}\` (name, network, address) VALUES (?, ?, ?)`,
                [name, network, stored]
            );
        }

        console.log('Database initialized successfully');
    } catch (error) {
        console.error('Error initializing database:', error);
        throw error;
    }
};

// Helper functions for database operations
const dbHelpers = {
    // Get all addresses for a network
    async getNetworkAddresses(network) {
        const [rows] = await database.query(
            `SELECT * FROM \`${walletTable()}\` WHERE network = ?`,
            [network]
        );
        return rows.map(rowWithDecryptedAddress).filter(Boolean);
    },

    // Get specific wallet address (decrypted for balance checks)
    async getWalletAddress(name) {
        const [rows] = await database.query(
            `SELECT * FROM \`${walletTable()}\` WHERE name = ?`,
            [name]
        );
        return rowWithDecryptedAddress(rows[0]);
    },

    // Update wallet address (encrypts before save)
    async updateWalletAddress(name, newAddress) {
        const [rows] = await database.query(
            `SELECT network FROM \`${walletTable()}\` WHERE name = ?`,
            [name]
        );
        if (!rows[0]) {
            throw new Error(`Wallet not found: ${name}`);
        }
        const encrypted = encryptAddress(newAddress.trim(), rows[0].network);
        await database.query(
            `UPDATE \`${walletTable()}\` SET address = ? WHERE name = ?`,
            [encrypted, name]
        );
    },

    // Get currency limit
    async getCurrencyLimit(currency) {
        const [rows] = await database.query(
            `SELECT * FROM \`${limitsTable()}\` WHERE currency = ?`,
            [currency]
        );
        return rows[0];
    },

    // Update currency limit
    async updateCurrencyLimit(currency, newLimit) {
        await database.query(
            `UPDATE \`${limitsTable()}\` SET limit_value = ? WHERE currency = ?`,
            [newLimit, currency]
        );
    },

    // Get all networks
    async getNetworks() {
        const [rows] = await database.query(
            `SELECT DISTINCT network FROM \`${walletTable()}\` ORDER BY network`
        );
        return rows.map(row => row.network);
    },

    // Get all currency limits for a network
    async getCurrencyLimits(network) {
        let query;
        let params;
        
        switch(network) {
            case 'BNB':
                query = `SELECT * FROM \`${limitsTable()}\` WHERE 
                    currency LIKE 'BNB%' OR 
                    currency LIKE '%-BNB' OR 
                    currency LIKE 'CAKE%' OR 
                    currency LIKE 'BABYDOGE%'`;
                params = [];
                break;
            case 'ETH':
                query = `SELECT * FROM \`${limitsTable()}\` WHERE 
                    currency LIKE 'ETH%' OR 
                    currency LIKE '%-ETH' OR
                    currency LIKE 'PEPE%'`;
                params = [];
                break;
            case 'TRX':
                query = `SELECT * FROM \`${limitsTable()}\` WHERE 
                    currency LIKE 'TRX%' OR 
                    currency LIKE '%-TRX' OR 
                    currency LIKE 'BTT%' OR
                    currency LIKE 'SHIBA%' OR
                    currency IN ('TRX-FS', 'TRX-FT', 'TRX-FO')`;
                params = [];
                break;
            case 'TON':
                query = `SELECT * FROM \`${limitsTable()}\` WHERE 
                    currency LIKE 'TON%' OR 
                    currency LIKE '%-TON' OR 
                    currency LIKE 'CATIZEN%' OR 
                    currency LIKE 'HAMSTR%' OR 
                    currency LIKE 'DOGS%' OR 
                    currency LIKE 'NOTCOIN%' OR 
                    currency LIKE 'RBTC%' OR 
                    currency LIKE 'X%'`;
                params = [];
                break;
            case 'SONIC':
                query = `SELECT * FROM \`${limitsTable()}\` WHERE currency = 'SONIC'`;
                params = [];
                break;
            default:
                query = `SELECT * FROM \`${limitsTable()}\` WHERE currency LIKE ? OR currency LIKE ?`;
                params = [`${network}%`, `%-${network}`];
        }

        const [rows] = await database.query(query, params);
        return rows;
    },

    /** Used by networkGate — defaults to enabled until network_monitor table exists */
    async isNetworkMonitoringEnabled(_networkCode) {
        return true;
    },

    async getEnabledMonitors() {
        const table = monitorsTable();
        const columns = await getMonitorTableColumns(database, table);
        let whereClause = '1 = 1';
        if (columns.has('enabled') && columns.has('is_active')) {
            whereClause = 'COALESCE(enabled, is_active) = 1';
        } else if (columns.has('enabled')) {
            whereClause = 'enabled = 1';
        } else if (columns.has('is_active')) {
            whereClause = 'is_active = 1';
        }

        const [rows] = await database.query(
            `SELECT * FROM \`${table}\` WHERE ${whereClause} ORDER BY id`,
        );
        return rows.map(rowWithDecryptedMonitor).filter(Boolean);
    },

    async getMonitorById(id) {
        const [rows] = await database.query(
            `SELECT * FROM \`${monitorsTable()}\` WHERE id = ?`,
            [id],
        );
        return rowWithDecryptedMonitor(rows[0]);
    },

    async getAllMonitors(network) {
        const [rows] = network
            ? await database.query(
                `SELECT * FROM \`${monitorsTable()}\` WHERE network = ? ORDER BY id DESC`,
                [network],
            )
            : await database.query(
                `SELECT * FROM \`${monitorsTable()}\` ORDER BY id DESC`,
            );
        return rows.map(rowWithDecryptedMonitor).filter(Boolean);
    },
};

// Initialize database
initDatabase();

// Export database helpers and initialization function
export const db = {
    ...dbHelpers,
    initDatabase
};
