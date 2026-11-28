/**
 * Polkadot (DOT) transfer monitor via Subscan API.
 * @see https://support.subscan.io/ — Account → List transfers
 *
 * Endpoint: POST https://polkadot.api.subscan.io/api/v2/scan/transfers
 * Auth: X-API-Key header (SUBSCAN_API_KEY in .env)
 *
 * Loads addresses with network=DOT from monitoring table.
 * Outgoing transfers above DOT limit → huge transfers table.
 * Smaller outgoing transfers → dottransfers table.
 */
import axios from 'axios';
import { HUGE_TRANSFERS_TABLE, TRANSFER_LIMITS_TABLE } from '../../config/tables.js';
import { db } from '../../config/database.js';
import { getMonitoringAddresses } from '../database/addressRepository.js';
import {
    encryptHash,
    encryptTxParty,
    encryptContract,
    encryptHugeTransferRow,
} from '../../utils/transactionCrypto.js';
import { forEachMonitoredAddress, startMonitorLoop } from '../monitoring/monitorRunner.js';

const SUBSCAN_BASE =
    process.env.SUBSCAN_DOT_API_URL?.trim() || 'https://polkadot.api.subscan.io';
const SUBSCAN_API_KEY = process.env.SUBSCAN_API_KEY?.trim() || '';
/** DOT uses 10 decimals (planck). */
const DOT_DECIMALS = 10;
const TRANSFERS_PAGE_SIZE = 20;

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function shortAddr(address) {
    if (!address || address.length < 12) return address || '?';
    return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

function dbQuery(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.query(sql, params, (err, result) => {
            if (err) reject(err);
            else resolve(result);
        });
    });
}

function logDot(message, details = '') {
    const suffix = details ? ` | ${details}` : '';
    console.log(`[DOT] ${message}${suffix}`);
}

function normalizeDotAddress(address) {
    return String(address || '').trim();
}

/** Subscan may return human amount or planck (amount_v2). */
function parseDotAmount(transfer) {
    if (transfer.amount_v2 != null && transfer.amount_v2 !== '') {
        const planck = Number(transfer.amount_v2);
        if (!Number.isNaN(planck)) {
            return planck / 10 ** DOT_DECIMALS;
        }
    }
    const amount = Number(transfer.amount);
    if (Number.isNaN(amount)) return 0;
    if (amount > 1e6) return amount / 10 ** DOT_DECIMALS;
    return amount;
}

function transferHash(transfer) {
    return (
        transfer.hash ||
        transfer.extrinsic_hash ||
        transfer.extrinsic_index ||
        `${transfer.block_num || ''}-${transfer.event_idx || transfer.extrinsic_idx || ''}`
    );
}

async function ensureDotTransfersTable() {
    await dbQuery(`
        CREATE TABLE IF NOT EXISTS dottransfers (
            id INT AUTO_INCREMENT PRIMARY KEY,
            hash VARCHAR(512) NOT NULL,
            amount DECIMAL(30,10) DEFAULT NULL,
            \`from\` VARCHAR(512) DEFAULT NULL,
            \`to\` VARCHAR(512) DEFAULT NULL,
            tokenSymbol VARCHAR(255) DEFAULT 'DOT',
            contract_type VARCHAR(512) DEFAULT 'native',
            fee DECIMAL(20,8) DEFAULT 0,
            network VARCHAR(50) DEFAULT 'DOT',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uk_hash (hash)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
}

async function getDotAddresses() {
    return getMonitoringAddresses('DOT');
}

async function fetchDotLimit() {
    const results = await dbQuery(
        `SELECT limit_value FROM ${TRANSFER_LIMITS_TABLE} WHERE symbol = ?`,
        ['DOT'],
    );
    if (!results.length) return null;
    return parseFloat(results[0].limit_value);
}

async function fetchTransfers(address) {
    if (!SUBSCAN_API_KEY) {
        throw new Error('SUBSCAN_API_KEY is not set in .env');
    }

    const url = `${SUBSCAN_BASE}/api/v2/scan/transfers`;
    const response = await axios.post(
        url,
        {
            address,
            row: TRANSFERS_PAGE_SIZE,
            page: 0,
        },
        {
            headers: {
                'Content-Type': 'application/json',
                'X-API-Key': SUBSCAN_API_KEY,
            },
            timeout: 30_000,
        },
    );

    const body = response.data;
    if (body?.code !== 0 && body?.code !== '0' && body?.code != null) {
        throw new Error(body.message || `Subscan error code ${body.code}`);
    }

    return body?.data?.transfers || [];
}

async function saveTransfer(transfer, wallet, dotLimit) {
    const hash = transferHash(transfer);
    const from = normalizeDotAddress(transfer.from);
    const to = normalizeDotAddress(transfer.to);
    const amount = parseDotAmount(transfer);
    const fee = transfer.fee != null ? Number(transfer.fee) || 0 : 0;
    const success = transfer.success !== false && transfer.success !== 0;
    const base = `hash=${hash} DOT ${amount} ${shortAddr(from)} → ${shortAddr(to)} wallet=${shortAddr(wallet)}`;

    if (!success) {
        logDot('NOT SAVED', `${base} reason=failed_extrinsic`);
        return;
    }

    if (!hash) {
        logDot('SKIP', `${base} reason=missing_hash`);
        return;
    }

    if (from !== wallet) {
        logDot('NOT SAVED', `${base} reason=incoming (we only save outgoing transfers)`);
        return;
    }

    if (amount <= 0.00001) {
        logDot('NOT SAVED', `${base} reason=dust threshold=0.00001`);
        return;
    }

    if (dotLimit == null || Number.isNaN(dotLimit)) {
        logDot('NOT SAVED', `${base} reason=no_DOT_limit_in_db`);
        return;
    }

    try {
        if (amount > dotLimit) {
            const result = await dbQuery(
                `INSERT INTO ${HUGE_TRANSFERS_TABLE}(hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                encryptHugeTransferRow({
                    hash,
                    from,
                    to,
                    network: 'DOT',
                    contract_type: 'native',
                    amount,
                    tokenSymbol: 'DOT',
                    fee: fee || 1,
                }),
            );
            logDot(
                'SAVED',
                `${base} table=${HUGE_TRANSFERS_TABLE} id=${result.insertId} limit=${dotLimit} (large_transfer)`,
            );
            return;
        }

        const result = await dbQuery(
            `INSERT INTO dottransfers(hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                encryptHash(hash),
                amount,
                encryptTxParty(from, 'DOT'),
                encryptTxParty(to, 'DOT'),
                'DOT',
                encryptContract('native'),
                fee,
                'DOT',
            ],
        );
        logDot(
            'SAVED',
            `${base} table=dottransfers id=${result.insertId} limit=${dotLimit} (normal_transfer)`,
        );
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            logDot('NOT SAVED', `${base} reason=duplicate_already_in_db`);
            return;
        }
        console.error(`[DOT] NOT SAVED | ${base} reason=db_error error=${err.message}`);
    }
}

async function processAddress(address, dotLimit) {
    const wallet = normalizeDotAddress(address);
    logDot('Checking wallet', shortAddr(wallet));

    for (let attempt = 0; attempt < 4; attempt++) {
        try {
            const transfers = await fetchTransfers(wallet);
            logDot(`Fetched ${transfers.length} transfer(s)`, `wallet=${shortAddr(wallet)}`);

            for (const transfer of transfers) {
                await saveTransfer(transfer, wallet, dotLimit);
                await delay(200);
            }
            return;
        } catch (error) {
            const status = error.response?.status;
            if ((status === 429 || status === 503) && attempt < 3) {
                const waitMs = 5000 * (attempt + 1);
                console.warn(`[DOT] Rate limited for ${shortAddr(wallet)}, retry in ${waitMs}ms`);
                await delay(waitMs);
                continue;
            }
            console.error(
                `[DOT] API error for ${shortAddr(wallet)}:`,
                error.response?.data || error.message,
            );
            throw error;
        }
    }
    throw new Error(`API failed after retries for ${shortAddr(wallet)}`);
}

async function startMonitoring() {
    logDot('─── cycle start ───');
    try {
        if (!SUBSCAN_API_KEY) {
            console.error('[DOT] SUBSCAN_API_KEY is not set — skipping cycle');
            return;
        }

        await ensureDotTransfersTable();
        const addresses = await getDotAddresses();
        logDot(`Monitoring cycle — ${addresses.length} wallet(s)`);

        if (addresses.length === 0) {
            logDot('No DOT addresses in database (network=DOT)');
            logDot('─── cycle complete ───');
            return;
        }

        const dotLimit = await fetchDotLimit();
        if (dotLimit == null) {
            logDot('No DOT row in transfer limits table — large/normal save needs symbol=DOT');
        } else {
            logDot(`DOT limit = ${dotLimit}`);
        }

        const { checked, failed } = await forEachMonitoredAddress(
        { network: 'DOT', checker: 'dot', delayMs: 1500, concurrency: 2 },
        async (address) => {
                await processAddress(address, dotLimit);
            },
        );

        logDot(`─── cycle complete (${checked} checked, ${failed} failed) ───`);
    } catch (error) {
        console.error('[DOT] Cycle failed:', error.message || error);
    }
}

export const initDot = (gapMs = 30000) => {
    startMonitorLoop({
        name: 'DOT',
        run: startMonitoring,
        gapMs,
        initialDelayMs: 4000,
    });
};

const isDirectRun =
    process.argv[1] && process.argv[1].replace(/\\/g, '/').includes('dotCheck.js');

if (isDirectRun) {
    startMonitoring()
        .then(() => setTimeout(() => process.exit(0), 5000))
        .catch((error) => {
            console.error('[DOT] Failed:', error.message || error);
            process.exit(1);
        });
}
