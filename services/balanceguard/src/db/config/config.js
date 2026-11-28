import '../../bootstrap/loadEnv.js';

function requireEnv(name) {
    const value = process.env[name];
    if (!value) {
        console.warn(`[balanceguard] Missing env: ${name}`);
    }
    return value ?? '';
}

export const config = {
    database: {
        host: process.env.DB_HOST || '127.0.0.1',
        user: process.env.DB_USER || 'root',
        password: requireEnv('DB_PASSWORD'),
        database: process.env.DB_NAME || 'trondatabase',
        port: parseInt(process.env.DB_PORT, 10) || 3306,
        waitForConnections: process.env.DB_WAIT_FOR_CONNECTIONS !== 'false',
        connectionLimit: parseInt(process.env.DB_CONNECTION_LIMIT, 10) || 2,
        maxIdle: parseInt(process.env.DB_MAX_IDLE, 10) || 1,
        idleTimeout: parseInt(process.env.DB_IDLE_MS, 10) || 10_000,
        queueLimit: parseInt(process.env.DB_QUEUE_LIMIT, 10) || 50,
    },
    database2: {
        host: process.env.DB2_HOST || '',
        user: process.env.DB2_USER || '',
        password: process.env.DB2_PASSWORD || '',
        database: process.env.DB2_NAME || '',
        port: parseInt(process.env.DB2_PORT, 10) || 3306,
    },
    telegram: {
        botToken: requireEnv('BALANCEGUARD_TELEGRAM_BOT_TOKEN') || requireEnv('TELEGRAM_BOT_TOKEN'),
        notificationGroupId:
            process.env.BALANCEGUARD_TELEGRAM_GROUP_ID
            || process.env.TELEGRAM_NOTIFICATION_GROUP_ID
            || '',
    },
    mattermost: {
        webhookUrl: process.env.BALANCEGUARD_MATTERMOST_WEBHOOK_URL || process.env.MATTERMOST_WEBHOOK_URL || '',
    },
    apis: {
        etherscanKey: process.env.ETH_SCAN_API_KEY || process.env.ETHERSCAN_KEY || '',
        bscApiKey: process.env.BSC_API_KEY || process.env.ETH_SCAN_API_KEY || '',
        cryptoApisKey: process.env.CRYPTOAPIS_API_KEY || '',
    },
};

export function isDb2Configured() {
    const { host, user, database } = config.database2;
    return Boolean(host && user && database);
}
