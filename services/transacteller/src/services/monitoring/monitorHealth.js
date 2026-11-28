import { db } from '../../config/database.js';
import { TABLES } from '../../config/tables.js';

const HEALTH_TABLE =
    process.env.TRANSACTELLER_MONITOR_HEALTH_TABLE?.trim() || 'transacteller_monitor_health';

let tableReady = false;

const queryAsync = (sql, params = []) =>
    new Promise((resolve, reject) => {
        db.query(sql, params, (err, results) => {
            if (err) reject(err);
            else resolve(results);
        });
    });

export function getMonitorHealthTableName() {
    return HEALTH_TABLE;
}

export async function ensureMonitorHealthTable() {
    if (tableReady) return;

    await queryAsync(`
        CREATE TABLE IF NOT EXISTS \`${HEALTH_TABLE}\` (
            id INT AUTO_INCREMENT PRIMARY KEY,
            address_id INT NOT NULL,
            network VARCHAR(50) NOT NULL,
            checker VARCHAR(64) NOT NULL,
            last_success_at DATETIME NULL,
            last_error_at DATETIME NULL,
            last_error_message VARCHAR(512) NULL,
            consecutive_failures INT NOT NULL DEFAULT 0,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY uk_address_checker (address_id, checker),
            INDEX idx_network (network),
            INDEX idx_failures (consecutive_failures),
            INDEX idx_last_success (last_success_at)
        )
    `);

    // FTM rebranded to Sonic — drop legacy checker rows so Monitor Health is not duplicated
    await queryAsync(`DELETE FROM \`${HEALTH_TABLE}\` WHERE checker = 'ftm'`);

    tableReady = true;
}

function trimMessage(message) {
    const text = String(message || 'Unknown error').trim();
    return text.length > 500 ? `${text.slice(0, 497)}...` : text;
}

export async function recordSuccess({ addressId, network, checker }) {
    await ensureMonitorHealthTable();

    await queryAsync(
        `INSERT INTO \`${HEALTH_TABLE}\`
            (address_id, network, checker, last_success_at, last_error_at, last_error_message, consecutive_failures)
         VALUES (?, ?, ?, NOW(), NULL, NULL, 0)
         ON DUPLICATE KEY UPDATE
            network = VALUES(network),
            last_success_at = NOW(),
            last_error_at = NULL,
            last_error_message = NULL,
            consecutive_failures = 0`,
        [addressId, network, checker],
    );
}

export async function recordFailure({ addressId, network, checker, message }) {
    await ensureMonitorHealthTable();

    const errorMessage = trimMessage(message);

    await queryAsync(
        `INSERT INTO \`${HEALTH_TABLE}\`
            (address_id, network, checker, last_success_at, last_error_at, last_error_message, consecutive_failures)
         VALUES (?, ?, ?, NULL, NOW(), ?, 1)
         ON DUPLICATE KEY UPDATE
            network = VALUES(network),
            last_error_at = NOW(),
            last_error_message = VALUES(last_error_message),
            consecutive_failures = consecutive_failures + 1`,
        [addressId, network, checker, errorMessage],
    );
}

export { TABLES };
