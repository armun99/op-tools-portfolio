import '../bootstrap/loadEnv.js';
import mysql from 'mysql2';

// Pool survives long scan cycles better than a single connection
// (idle kill / ECONNRESET mid-sweep).
const database = mysql.createPool({
    host: process.env.DB_HOST || '172.86.124.155',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '', // REQUIRED: Set DB_PASSWORD in .env file
    database: process.env.DB_NAME || 'trondatabase',
    port: parseInt(process.env.DB_PORT, 10) || 3306,
    waitForConnections: true,
    connectionLimit: parseInt(process.env.DB_POOL_SIZE || '5', 10) || 5,
    connectTimeout: 10000,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
});

if (!process.env.DB_PASSWORD) {
    console.warn('⚠️  Warning: DB_PASSWORD not set in .env file. Using empty password.');
}

// Smoke-check pool on boot (non-fatal if remote is briefly down)
database.getConnection((err, conn) => {
    if (err) {
        console.error('Error connecting to database:', err.message);
        return;
    }
    console.log('Connected to database');
    conn.release();
});

export const db = database;

// Legacy export for modules that awaited dbReady
export const dbReady = Promise.resolve();
