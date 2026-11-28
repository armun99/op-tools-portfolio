/**
 * Filecoin (FIL) transfer monitor via Filfox API.
 *
 * Addresses: network=FIL in transacteller_addresses.
 * Limits: transacteller_limits (symbol=FIL).
 * Outgoing above limit → transacteller_huge_transfers; smaller → filtransfers.
 *
 * CLI preview:
 *   npm run test:fil
 *   node src/services/blockchain/filCheck.js <f1/f3 address>
 */
import '../../bootstrap/loadEnv.js';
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

const FILFOX_BASE = (process.env.FILFOX_API_URL || 'https://filfox.info/api/v1').replace(/\/$/, '');
const FIL_ATTO = 10n ** 18n;
const MESSAGES_PAGE_SIZE = 25;
const DUST_THRESHOLD = 0.00001;
const TOKEN_SYMBOL = 'FIL';
const NETWORK = 'FIL';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function logFil(message, details = '') {
    const suffix = details ? ` | ${details}` : '';
    console.log(`[FIL] ${message}${suffix}`);
}

function shortAddr(address) {
    if (!address || address.length < 12) return address || '?';
    return `${address.slice(0, 8)}…${address.slice(-6)}`;
}

function dbQuery(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.query(sql, params, (err, result) => {
            if (err) reject(err);
            else resolve(result);
        });
    });
}

function normalizeFilAddress(address) {
    return String(address || '').trim();
}

function parseFilAmount(attoValue) {
    try {
        const atto = BigInt(String(attoValue || '0'));
        if (atto <= 0n) return 0;
        return Number(atto) / Number(FIL_ATTO);
    } catch {
        return 0;
    }
}

function parseMessageFee(message) {
    const fee = message?.fee;
    if (!fee) return 0;
    try {
        const total =
            BigInt(fee.baseFeeBurn || 0) +
            BigInt(fee.overEstimationBurn || 0) +
            BigInt(fee.minerTip || 0) +
            BigInt(fee.minerPenalty || 0);
        return Number(total) / Number(FIL_ATTO);
    } catch {
        return 0;
    }
}

async function ensureFilTransfersTable() {
    await dbQuery(`
        CREATE TABLE IF NOT EXISTS filtransfers (
            id INT AUTO_INCREMENT PRIMARY KEY,
            hash VARCHAR(512) NOT NULL,
            amount DECIMAL(30,10) DEFAULT NULL,
            \`from\` VARCHAR(512) DEFAULT NULL,
            \`to\` VARCHAR(512) DEFAULT NULL,
            tokenSymbol VARCHAR(255) DEFAULT 'FIL',
            contract_type VARCHAR(512) DEFAULT 'native',
            fee DECIMAL(20,8) DEFAULT 0,
            network VARCHAR(50) DEFAULT 'FIL',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uk_hash (hash)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
}

async function fetchFilLimit() {
    const rows = await dbQuery(
        `SELECT limit_value FROM ${TRANSFER_LIMITS_TABLE} WHERE symbol = ?`,
        [TOKEN_SYMBOL],
    );
    if (!rows.length) return null;
    return parseFloat(rows[0].limit_value);
}

export async function fetchFilMessages(address, pageSize = MESSAGES_PAGE_SIZE) {
    const wallet = normalizeFilAddress(address);
    const url = `${FILFOX_BASE}/address/${encodeURIComponent(wallet)}/messages`;
    const response = await axios.get(url, {
        params: { pageSize, page: 0 },
        timeout: 30_000,
        validateStatus: (s) => s < 500,
    });

    if (response.status !== 200) {
        throw new Error(`Filfox status ${response.status}`);
    }

    const messages = response.data?.messages;
    return Array.isArray(messages) ? messages : [];
}

function parseOutgoingSend(message, wallet) {
    if (!message || message.method !== 'Send') return null;
    if (message.receipt?.exitCode !== 0 && message.receipt?.exitCode !== '0') return null;

    const from = normalizeFilAddress(message.from);
    if (from !== wallet) return null;

    const amount = parseFilAmount(message.value);
    if (amount <= DUST_THRESHOLD) return null;

    return {
        hash: message.cid || message.hash,
        from,
        to: normalizeFilAddress(message.to),
        amount,
        fee: parseMessageFee(message),
        timestamp: message.timestamp ? Number(message.timestamp) * 1000 : null,
    };
}

export async function getFilOutgoingTransfers(address, pageSize = MESSAGES_PAGE_SIZE) {
    const wallet = normalizeFilAddress(address);
    const messages = await fetchFilMessages(wallet, pageSize);
    const transfers = [];

    for (const message of messages) {
        const transfer = parseOutgoingSend(message, wallet);
        if (transfer) transfers.push(transfer);
    }

    return transfers.sort((a, b) => Number(b.timestamp || 0) - Number(a.timestamp || 0));
}

async function saveTransfer(transfer, filLimit) {
    const { hash, from, to, amount, fee } = transfer;
    const base = `hash=${hash} FIL ${amount} ${shortAddr(from)} → ${shortAddr(to)}`;

    if (filLimit == null || Number.isNaN(filLimit)) {
        logFil('NOT SAVED', `${base} reason=no_FIL_limit_in_db`);
        return;
    }

    try {
        if (amount > filLimit) {
            const result = await dbQuery(
                `INSERT INTO ${HUGE_TRANSFERS_TABLE}(hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                encryptHugeTransferRow({
                    hash,
                    from,
                    to,
                    network: NETWORK,
                    contract_type: 'native',
                    amount,
                    tokenSymbol: TOKEN_SYMBOL,
                    fee: fee || 1,
                }),
            );
            logFil(
                'SAVED',
                `${base} table=${HUGE_TRANSFERS_TABLE} id=${result.insertId} limit=${filLimit} (large_transfer)`,
            );
            return;
        }

        const result = await dbQuery(
            `INSERT INTO filtransfers(hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                encryptHash(hash),
                amount,
                encryptTxParty(from, NETWORK),
                encryptTxParty(to, NETWORK),
                TOKEN_SYMBOL,
                encryptContract('native'),
                fee,
                NETWORK,
            ],
        );
        logFil(
            'SAVED',
            `${base} table=filtransfers id=${result.insertId} limit=${filLimit} (normal_transfer)`,
        );
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            logFil('NOT SAVED', `${base} reason=duplicate_already_in_db`);
            return;
        }
        console.error(`[FIL] NOT SAVED | ${base} reason=db_error error=${err.message}`);
    }
}

async function processAddress(address, filLimit) {
    const wallet = normalizeFilAddress(address);
    logFil('Checking wallet', shortAddr(wallet));

    const transfers = await getFilOutgoingTransfers(wallet);
    logFil(`Fetched ${transfers.length} outgoing Send(s)`, `wallet=${shortAddr(wallet)}`);

    for (const transfer of transfers) {
        await saveTransfer(transfer, filLimit);
        await delay(150);
    }
}

async function startMonitoring() {
    logFil('─── cycle start ───');
    try {
        await ensureFilTransfersTable();
        const addresses = await getMonitoringAddresses('FIL');
        logFil(`Monitoring cycle — ${addresses.length} wallet(s)`);

        if (addresses.length === 0) {
            logFil('No FIL addresses in database (network=FIL)');
            logFil('─── cycle complete ───');
            return;
        }

        const filLimit = await fetchFilLimit();
        if (filLimit == null) {
            logFil('No FIL row in transfer limits table — saves need symbol=FIL');
        } else {
            logFil(`FIL limit = ${filLimit}`);
        }

        const { checked, failed } = await forEachMonitoredAddress(
        { network: 'FIL', checker: 'fil', delayMs: 1500, concurrency: 2 },
        async (address) => {
                await processAddress(address, filLimit);
            },
        );

        logFil(`─── cycle complete (${checked} checked, ${failed} failed) ───`);
    } catch (error) {
        console.error('[FIL] Cycle failed:', error.message || error);
    }
}

export const initFil = (gapMs = 30000) => {
    startMonitorLoop({
        name: 'FIL',
        run: startMonitoring,
        gapMs,
        initialDelayMs: 5500,
    });
};

function formatWhen(timestampMs) {
    if (!timestampMs) return '—';
    return new Date(timestampMs).toISOString().replace('T', ' ').slice(0, 19);
}

export async function previewFilWallet(address, pageSize = MESSAGES_PAGE_SIZE) {
    const wallet = normalizeFilAddress(address);
    if (!wallet) throw new Error('FIL address is empty');

    logFil('─── preview start ───');
    logFil('API', FILFOX_BASE);
    logFil('Wallet', shortAddr(wallet));

    const [transfers, filLimit] = await Promise.all([
        getFilOutgoingTransfers(wallet, pageSize),
        fetchFilLimit(),
    ]);

    logFil('Threshold (FIL)', filLimit != null ? String(filLimit) : 'not set in transacteller_limits');
    logFil('Outgoing Send txs', String(transfers.length));
    console.log('');

    for (const tx of transfers) {
        const saveHint =
            filLimit == null
                ? 'outgoing (limit unknown)'
                : tx.amount > filLimit
                  ? '→ would save HUGE_TRANSFERS'
                  : '→ would save filtransfers';

        console.log(`[OUTGOING] ${tx.amount} FIL fee=${tx.fee} ${saveHint}`);
        console.log(`  hash: ${tx.hash}`);
        console.log(`  to: ${tx.to}`);
        console.log(`  time: ${formatWhen(tx.timestamp)}`);
        console.log('');
    }

    logFil('─── preview complete ───');
    return { transfers, filLimit };
}

const isDirectRun =
    process.argv[1] && process.argv[1].replace(/\\/g, '/').includes('filCheck.js');

if (isDirectRun) {
    const address = process.argv[2]?.trim();
    if (!address) {
        console.error('[FIL] Usage: node src/services/blockchain/filCheck.js <address>');
        process.exit(1);
    }

    previewFilWallet(address)
        .then(() => process.exit(0))
        .catch((error) => {
            console.error('[FIL] Failed:', error.message || error);
            process.exit(1);
        });
}
