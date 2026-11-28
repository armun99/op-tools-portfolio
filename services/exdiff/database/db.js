import '../src/bootstrap/loadEnv.js';
import mysql from 'mysql2/promise';

function exdiffEnv(name, fallback) {
    const value = process.env[name]?.trim();
    if (value) return value;
    return process.env[fallback]?.trim() || '';
}

const exdiffHost = exdiffEnv('EXDIFF_DB_HOST', 'DB_HOST');
const exdiffUser = exdiffEnv('EXDIFF_DB_USER', 'DB_USER');
const exdiffPassword = process.env.EXDIFF_DB_PASSWORD ?? process.env.DB_PASSWORD ?? '';
const exdiffDatabase = exdiffEnv('EXDIFF_DB_NAME', 'DB_NAME');

if (!exdiffHost || !exdiffUser || !exdiffDatabase) {
    throw new Error(
        'Missing exdiff database config. Set EXDIFF_DB_HOST, EXDIFF_DB_USER, and EXDIFF_DB_NAME in .env (or use DB_* for the same MySQL server).'
    );
}

/** mysql2 needs an object for TLS; set EXDIFF_DB_SSL_REJECT_UNAUTHORIZED=false for self-signed / private CA */
function buildMysqlSslOption() {
    if (process.env.EXDIFF_DB_SSL !== 'true') {
        return false;
    }
    const rejectUnauthorized = process.env.EXDIFF_DB_SSL_REJECT_UNAUTHORIZED !== 'false';
    return { rejectUnauthorized };
}

const dbConfig = {
    host: exdiffHost,
    user: exdiffUser,
    password: exdiffPassword,
    database: exdiffDatabase,
    port: parseInt(process.env.EXDIFF_DB_PORT || process.env.DB_PORT || '3306', 10),
    connectTimeout: parseInt(process.env.EXDIFF_DB_CONNECT_TIMEOUT_MS || '60000', 10),
    connectionLimit: parseInt(process.env.EXDIFF_DB_CONNECTION_LIMIT || '2', 10),
    maxIdle: parseInt(process.env.EXDIFF_DB_MAX_IDLE || '1', 10),
    idleTimeout: parseInt(process.env.EXDIFF_DB_IDLE_MS || '10000', 10),
    queueLimit: 50,
    queueLimit: 0,
    ssl: buildMysqlSslOption(),
    charset: 'utf8mb4',
    enableKeepAlive: process.env.EXDIFF_DB_ENABLE_KEEPALIVE !== 'false',
    keepAliveInitialDelay: parseInt(process.env.EXDIFF_DB_KEEPALIVE_INITIAL_DELAY_MS || '10000', 10)
};

// Create connection pool
let pool = mysql.createPool(dbConfig);

const DEFAULT_QUERY_MAX_ATTEMPTS = Math.max(1, parseInt(process.env.EXDIFF_DB_QUERY_MAX_ATTEMPTS || '4', 10));

/** Errors that often clear after a fresh pool or short delay (idle timeout, network blip). */
function isTransientPoolError(err) {
    if (!err) return false;
    const transientCodes = new Set([
        'ECONNRESET',
        'ECONNREFUSED',
        'ETIMEDOUT',
        'EPIPE',
        'ECONNABORTED',
        'PROTOCOL_CONNECTION_LOST',
        'PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR'
    ]);
    if (transientCodes.has(err.code)) return true;
    const msg = String(err.message || '');
    if (/ECONNRESET|ECONNREFUSED|ETIMEDOUT|server has gone away|closed state/i.test(msg)) return true;
    return false;
}

// Simple reconnection function
async function reconnectDatabase() {
    try {
        console.log('🔄 Reconnecting database...');
        
        // Close old pool if exists
        if (pool && !pool._closed) {
            await pool.end();
        }
        
        // Create new pool
        pool = mysql.createPool(dbConfig);
        
        // Test connection
        const connection = await pool.getConnection();
        await connection.ping();
        connection.release();
        
        console.log('✅ Database reconnected successfully');
        return true;
    } catch (error) {
        console.error('❌ Database reconnection failed:', error.message);
        return false;
    }
}

// Query wrapper with retries — helps cron / periodic runs after idle pool connections die
async function executeQuery(query, params = []) {
    let lastError;
    for (let attempt = 0; attempt < DEFAULT_QUERY_MAX_ATTEMPTS; attempt++) {
        try {
            const [results] = await pool.execute(query, params);
            return results;
        } catch (error) {
            lastError = error;
            const willRetry =
                isTransientPoolError(error) && attempt < DEFAULT_QUERY_MAX_ATTEMPTS - 1;
            if (!willRetry) {
                throw error;
            }
            console.warn(
                `⚠️ DB transient error (${error.code || error.message}), retry ${attempt + 1}/${DEFAULT_QUERY_MAX_ATTEMPTS - 1}...`
            );
            await reconnectDatabase();
            await new Promise((r) => setTimeout(r, 150 * 2 ** attempt));
        }
    }
    throw lastError;
}

// Callback-style wrapper for backward compatibility
function queryWithCallback(query, params, callback) {
    if (typeof params === 'function') {
        callback = params;
        params = [];
    }

    executeQuery(query, params)
        .then(results => callback(null, results))
        .catch(error => callback(error, null));
}

// Export the database interface
export const db = {
    query: queryWithCallback,
    execute: executeQuery,
    getConnection: () => pool.getConnection(),
    end: () => pool.end()
};

// Export reconnection function
export { reconnectDatabase };

/** Base symbols excluded from price fetch for a given exchange (see exchange_excluded_symbols.exchange). */
export async function getExcludedSymbolsForExchange(exchange) {
    const rows = await executeQuery(
        'SELECT symbol FROM exchange_excluded_symbols WHERE exchange = ?',
        [exchange]
    );
    return rows.map((row) => row.symbol);
}


// Function to create the 'sources' table if it doesn't exist
export async function createSourcesTable() {
    const createTableQuery = `
        CREATE TABLE IF NOT EXISTS sources (
            id VARCHAR(255) PRIMARY KEY,
            title VARCHAR(255),
            code VARCHAR(255),
            price_source VARCHAR(255),
            exchange_code VARCHAR(255),
            threshold DECIMAL(5,2) DEFAULT NULL,
            sources_threshold DECIMAL(5,2) DEFAULT NULL
        )
    `;
    
    try {
        await executeQuery(createTableQuery);
        // Add threshold column to existing tables that were created before this column existed
        try {
            await executeQuery(`ALTER TABLE sources ADD COLUMN threshold DECIMAL(5,2) DEFAULT NULL`);
            console.log('✅ Added threshold column to sources table.');
        } catch (alterError) {
            // Column already exists — ignore
        }
        try {
            await executeQuery(`ALTER TABLE sources ADD COLUMN sources_threshold DECIMAL(5,2) DEFAULT NULL`);
            console.log('✅ Added sources_threshold column to sources table.');
        } catch (alterError) {
            // Column already exists — ignore
        }
        try {
            await executeQuery(`ALTER TABLE sources DROP COLUMN source_threshold`);
            console.log('✅ Dropped legacy source_threshold column from sources table.');
        } catch (alterError) {
            // Column does not exist — ignore
        }
        console.log('✅ Sources table is ready.');
    } catch (error) {
        console.error('❌ Error creating sources table:', error.message);
        throw error;
    }
}

// Fetch all sources from the database
export function getAllSources(callback) {
    db.query('SELECT * FROM sources', (err, results) => {
        if (err) {
            console.error('❌ Error fetching sources:', err.message);
            callback(err, null);
        } else {
            callback(null, results);
        }
    });
}

// Fetch a single source by id
export function getSourceById(id, callback) {
    db.query('SELECT * FROM sources WHERE id = ?', [id], (err, results) => {
        if (err) {
            console.error('❌ Error fetching source by id:', err.message);
            callback(err, null);
        } else {
            callback(null, results[0]);
        }
    });
}

// Add a new source to the database
export function addSource(data, callback) {
    const insertQuery = `INSERT INTO sources (id, title, code, price_source, exchange_code, threshold, sources_threshold) VALUES (?, ?, ?, ?, ?, ?, ?)`;
    const threshold = (data.threshold !== undefined && data.threshold !== '') ? parseFloat(data.threshold) : null;
    const sourcesThreshold = (data.sources_threshold !== undefined && data.sources_threshold !== '') ? parseFloat(data.sources_threshold) : null;
    
    db.query(insertQuery, [data.id, data.title, data.code, data.price_source, data.exchange_code, threshold, sourcesThreshold], (err, result) => {
        if (err) {
            console.error('❌ Error adding new source:', err.message);
            callback(err, null);
        } else {
            console.log('✅ Source added successfully:', data.code);
            callback(null, result);
        }
    });
}

// Fetch a single source by code (symbol)
export function getSourceByCode(code, callback) {
    db.query('SELECT * FROM sources WHERE code = ?', [code], (err, results) => {
        if (err) {
            console.error('❌ Error fetching source by code:', err.message);
            callback(err, null);
        } else {
            callback(null, results[0]);
        }
    });
}

// Update a source identified by code
export function updateSourceByCode(code, data, callback) {
    const updateQuery = `UPDATE sources SET id = ?, title = ?, price_source = ?, exchange_code = ?, threshold = ?, sources_threshold = ? WHERE code = ?`;
    const threshold = (data.threshold !== undefined && data.threshold !== '') ? parseFloat(data.threshold) : null;
    const sourcesThreshold = (data.sources_threshold !== undefined && data.sources_threshold !== '') ? parseFloat(data.sources_threshold) : null;
    db.query(updateQuery, [data.id, data.title, data.price_source, data.exchange_code, threshold, sourcesThreshold, code], (err, result) => {
        if (err) {
            console.error('❌ Error updating source by code:', err.message);
            callback(err, null);
        } else {
            console.log('✅ Source updated successfully:', code);
            callback(null, result);
        }
    });
}

// Delete a source by code
export function deleteSourceByCode(code, callback) {
    db.query('DELETE FROM sources WHERE code = ?', [code], (err, result) => {
        if (err) {
            console.error('❌ Error deleting source by code:', err.message);
            callback(err, null);
        } else {
            console.log('✅ Source deleted successfully:', code);
            callback(null, result);
        }
    });
}

// Graceful shutdown function
export async function closeDatabaseConnection() {
    try {
        if (pool && !pool._closed) {
            await pool.end();
            console.log('✅ Database connection pool closed gracefully');
        }
    } catch (error) {
        console.error('❌ Error closing database connection:', error.message);
    }
}
