/**
 * SUI transfer monitor via Mysten JSON-RPC.
 *
 * Addresses: network=SUI in transacteller_addresses.
 * Limits: transacteller_limits (symbol SUI for native, token symbol for coins).
 * Outgoing above limit → transacteller_huge_transfers; smaller → suitransfers.
 *
 * CLI preview:
 *   npm run test:sui
 *   node src/services/blockchain/suiCheck.js 0xYourAddress...
 */
import '../../bootstrap/loadEnv.js';
import { SuiJsonRpcClient } from '@mysten/sui/jsonRpc';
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

const SUI_TEST_ADDRESS = '';

const TX_LIMIT_PER_DIRECTION = 25;
const SUI_COIN_TYPE = '0x2::sui::SUI';
const DUST_THRESHOLD = 0.00001;

const client = new SuiJsonRpcClient({
    url: process.env.SUI_RPC_URL || 'https://sui-rpc.publicnode.com',
});

const coinMetadataCache = new Map();
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function logSui(message, details = '') {
    const suffix = details ? ` | ${details}` : '';
    console.log(`[SUI] ${message}${suffix}`);
}

function shortAddr(address) {
    if (!address || address.length < 14) return address || '?';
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

function normalizeSuiAddress(address) {
    return String(address || '').trim();
}

function getAddressOwner(owner) {
    if (!owner) return null;
    if (typeof owner === 'string') return owner;
    return owner.AddressOwner || owner.ObjectOwner || null;
}

function getTokenSymbol(coinType) {
    const parts = coinType.split('::');
    return parts[parts.length - 1] || coinType;
}

function limitSymbolForTransfer(transfer) {
    return transfer.assetType === 'native' ? 'SUI' : transfer.tokenSymbol;
}

/** One tx can move multiple assets — keep rows unique in DB. */
function storageHash(digest, tokenSymbol) {
    return `${digest}#${tokenSymbol}`;
}

async function getCoinDecimals(coinType) {
    if (coinMetadataCache.has(coinType)) {
        return coinMetadataCache.get(coinType);
    }

    if (coinType === SUI_COIN_TYPE) {
        coinMetadataCache.set(coinType, 9);
        return 9;
    }

    try {
        const metadata = await client.getCoinMetadata({ coinType });
        const decimals = metadata?.decimals ?? 9;
        coinMetadataCache.set(coinType, decimals);
        return decimals;
    } catch {
        coinMetadataCache.set(coinType, 9);
        return 9;
    }
}

function formatTokenAmount(rawAmount, decimals) {
    const amount = BigInt(rawAmount || 0);
    const abs = amount < 0n ? -amount : amount;
    return Number(abs) / 10 ** decimals;
}

function findCounterparty(tx, monitoredAddress, coinType) {
    const normalized = monitoredAddress.toLowerCase();
    let best = null;
    let bestAbs = 0n;

    for (const change of tx.balanceChanges || []) {
        const owner = getAddressOwner(change.owner);
        if (!owner || owner.toLowerCase() === normalized) continue;
        if (change.coinType !== coinType) continue;

        const rawAmount = BigInt(change.amount || 0);
        if (rawAmount <= 0n) continue;

        const abs = rawAmount;
        if (abs > bestAbs) {
            bestAbs = abs;
            best = owner;
        }
    }

    return best || 'Unknown';
}

async function parseTransfers(tx, monitoredAddress) {
    const normalized = monitoredAddress.toLowerCase();
    const changes = tx.balanceChanges || [];
    const transfers = [];
    const uniqueCoinTypes = [...new Set(changes.map((change) => change.coinType))];
    const decimalsByCoinType = new Map();

    await Promise.all(
        uniqueCoinTypes.map(async (coinType) => {
            decimalsByCoinType.set(coinType, await getCoinDecimals(coinType));
        }),
    );

    for (const change of changes) {
        const owner = getAddressOwner(change.owner);
        if (!owner || owner.toLowerCase() !== normalized) continue;

        const rawAmount = BigInt(change.amount || 0);
        if (rawAmount === 0n) continue;

        const coinType = change.coinType;
        const decimals = decimalsByCoinType.get(coinType) ?? 9;
        const tokenSymbol = getTokenSymbol(coinType);
        const isNative = coinType === SUI_COIN_TYPE;

        transfers.push({
            hash: tx.digest,
            amount: formatTokenAmount(rawAmount, decimals),
            direction: rawAmount < 0n ? 'outgoing' : 'incoming',
            tokenSymbol,
            coinType,
            assetType: isNative ? 'native' : 'token',
            from: rawAmount < 0n ? monitoredAddress : findCounterparty(tx, monitoredAddress, coinType),
            to: rawAmount < 0n ? findCounterparty(tx, monitoredAddress, coinType) : monitoredAddress,
            timestampMs: tx.timestampMs ? Number(tx.timestampMs) : null,
            fee: tx.effects?.gasUsed?.totalGas
                ? Number(tx.effects.gasUsed.totalGas) / 1_000_000_000
                : 0,
        });
    }

    return transfers;
}

export async function getLatestSuiTransactions(address, limitPerDirection = TX_LIMIT_PER_DIRECTION) {
    const [sent, received] = await Promise.all([
        client.queryTransactionBlocks({
            filter: { FromAddress: address },
            options: {
                showEffects: true,
                showBalanceChanges: true,
                showInput: true,
            },
            limit: limitPerDirection,
            order: 'descending',
        }),
        client.queryTransactionBlocks({
            filter: { ToAddress: address },
            options: {
                showEffects: true,
                showBalanceChanges: true,
                showInput: true,
            },
            limit: limitPerDirection,
            order: 'descending',
        }),
    ]);

    const txMap = new Map();
    for (const tx of [...sent.data, ...received.data]) {
        txMap.set(tx.digest, tx);
    }

    return Array.from(txMap.values()).sort(
        (a, b) => Number(b.timestampMs || 0) - Number(a.timestampMs || 0),
    );
}

export async function getLatestSuiTransfers(address, limitPerDirection = TX_LIMIT_PER_DIRECTION) {
    const transactions = await getLatestSuiTransactions(address, limitPerDirection);
    const transfers = [];

    for (const tx of transactions) {
        transfers.push(...(await parseTransfers(tx, address)));
    }

    return transfers.sort((a, b) => Number(b.timestampMs || 0) - Number(a.timestampMs || 0));
}

async function ensureSuiTransfersTable() {
    await dbQuery(`
        CREATE TABLE IF NOT EXISTS suitransfers (
            id INT AUTO_INCREMENT PRIMARY KEY,
            hash VARCHAR(512) NOT NULL,
            amount DECIMAL(30,10) DEFAULT NULL,
            \`from\` VARCHAR(512) DEFAULT NULL,
            \`to\` VARCHAR(512) DEFAULT NULL,
            tokenSymbol VARCHAR(255) DEFAULT 'SUI',
            contract_type VARCHAR(512) DEFAULT 'native',
            fee DECIMAL(20,8) DEFAULT 0,
            network VARCHAR(50) DEFAULT 'SUI',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uk_hash_token (hash, tokenSymbol)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
}

async function fetchTransferLimits() {
    const results = await dbQuery(
        `SELECT symbol, limit_value FROM ${TRANSFER_LIMITS_TABLE}`,
        [],
    );
    const limits = {};
    for (const row of results) {
        limits[row.symbol] = parseFloat(row.limit_value);
    }
    return limits;
}

export async function fetchSuiLimit() {
    const limits = await fetchTransferLimits();
    return limits.SUI ?? null;
}

async function saveTransfer(transfer, wallet, transferLimits) {
    const limitSymbol = limitSymbolForTransfer(transfer);
    const limit = transferLimits[limitSymbol];
    const rowKey = storageHash(transfer.hash, transfer.tokenSymbol);
    const from = normalizeSuiAddress(transfer.from);
    const to = normalizeSuiAddress(transfer.to);
    const amount = transfer.amount;
    const fee = transfer.fee ?? 0;
    const contractType = transfer.assetType === 'native' ? 'native' : transfer.coinType;
    const base = `hash=${transfer.hash} ${limitSymbol} ${amount} ${shortAddr(from)} → ${shortAddr(to)} wallet=${shortAddr(wallet)}`;

    if (transfer.direction !== 'outgoing') {
        logSui('NOT SAVED', `${base} reason=incoming (we only save outgoing transfers)`);
        return;
    }

    if (amount <= DUST_THRESHOLD) {
        logSui('NOT SAVED', `${base} reason=dust threshold=${DUST_THRESHOLD}`);
        return;
    }

    if (limit == null || Number.isNaN(limit)) {
        logSui('NOT SAVED', `${base} reason=no_limit_for_symbol symbol=${limitSymbol}`);
        return;
    }

    try {
        if (amount > limit) {
            const result = await dbQuery(
                `INSERT INTO ${HUGE_TRANSFERS_TABLE}(hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                encryptHugeTransferRow({
                    hash: rowKey,
                    from,
                    to,
                    network: 'SUI',
                    contract_type: contractType,
                    amount,
                    tokenSymbol: limitSymbol,
                    fee: fee || 1,
                }),
            );
            logSui(
                'SAVED',
                `${base} table=${HUGE_TRANSFERS_TABLE} id=${result.insertId} limit=${limit} (large_transfer)`,
            );
            return;
        }

        const result = await dbQuery(
            `INSERT INTO suitransfers(hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                encryptHash(rowKey),
                amount,
                encryptTxParty(from, 'SUI'),
                encryptTxParty(to, 'SUI'),
                limitSymbol,
                encryptContract(contractType),
                fee,
                'SUI',
            ],
        );
        logSui(
            'SAVED',
            `${base} table=suitransfers id=${result.insertId} limit=${limit} (normal_transfer)`,
        );
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            logSui('NOT SAVED', `${base} reason=duplicate_already_in_db`);
            return;
        }
        console.error(`[SUI] NOT SAVED | ${base} reason=db_error error=${err.message}`);
    }
}

async function processAddress(address, transferLimits) {
    const wallet = normalizeSuiAddress(address);
    logSui('Checking wallet', shortAddr(wallet));

    const transfers = await getLatestSuiTransfers(wallet);
    logSui(`Fetched ${transfers.length} transfer(s)`, `wallet=${shortAddr(wallet)}`);

    for (const transfer of transfers) {
        await saveTransfer(transfer, wallet, transferLimits);
        await delay(150);
    }
}

async function startMonitoring() {
    logSui('─── cycle start ───');
    try {
        await ensureSuiTransfersTable();
        const addresses = await getMonitoringAddresses('SUI');
        logSui(`Monitoring cycle — ${addresses.length} wallet(s)`);

        if (addresses.length === 0) {
            logSui('No SUI addresses in database (network=SUI)');
            logSui('─── cycle complete ───');
            return;
        }

        const transferLimits = await fetchTransferLimits();
        if (transferLimits.SUI == null) {
            logSui('No SUI row in transfer limits table — native saves need symbol=SUI');
        } else {
            logSui(`SUI limit = ${transferLimits.SUI}`);
        }

        const { checked, failed } = await forEachMonitoredAddress(
        { network: 'SUI', checker: 'sui', delayMs: 1500, concurrency: 2 },
        async (address) => {
                await processAddress(address, transferLimits);
            },
        );

        logSui(`─── cycle complete (${checked} checked, ${failed} failed) ───`);
    } catch (error) {
        console.error('[SUI] Cycle failed:', error.message || error);
    }
}

export const initSui = (gapMs = 30000) => {
    startMonitorLoop({
        name: 'SUI',
        run: startMonitoring,
        gapMs,
        initialDelayMs: 5000,
    });
};

function classifyOutgoing(transfer, suiLimit) {
    if (transfer.direction !== 'outgoing') return null;
    if (suiLimit == null || !Number.isFinite(suiLimit)) return 'preview';
    return transfer.amount > suiLimit ? 'huge_transfers' : 'suitransfers';
}

function formatWhen(timestampMs) {
    if (!timestampMs) return '—';
    return new Date(timestampMs).toISOString().replace('T', ' ').slice(0, 19);
}

function printTransfersToTerminal(address, transfers, suiLimit) {
    console.log('');
    logSui('─── transfer preview ───');
    logSui('Wallet', shortAddr(address));
    logSui(
        'Threshold (SUI)',
        suiLimit != null ? String(suiLimit) : 'not set in transacteller_limits',
    );
    logSui('Transfers found', String(transfers.length));
    console.log('');

    if (transfers.length === 0) {
        logSui('No balance changes for this wallet in the fetched window.');
        return;
    }

    for (const tx of transfers) {
        const saveTarget = classifyOutgoing(tx, suiLimit);
        const saveHint =
            tx.direction === 'outgoing'
                ? saveTarget === 'preview'
                    ? 'outgoing (limit unknown)'
                    : saveTarget === 'huge_transfers'
                      ? '→ would save HUGE_TRANSFERS'
                      : '→ would save suitransfers'
                : 'incoming (skip)';

        console.log(
            [
                `[${tx.direction.toUpperCase()}]`,
                `${tx.amount} ${tx.tokenSymbol}`,
                `(${tx.assetType})`,
                `fee=${tx.fee ?? '?'}`,
                saveHint,
            ].join(' '),
        );
        console.log(`  hash: ${tx.hash}`);
        console.log(`  coin: ${tx.coinType}`);
        console.log(`  time: ${formatWhen(tx.timestampMs)}`);
        console.log('');
    }
}

export async function previewSuiWallet(address, limitPerDirection = TX_LIMIT_PER_DIRECTION) {
    const wallet = String(address || '').trim();
    if (!wallet) {
        throw new Error('SUI address is empty');
    }

    logSui('RPC', process.env.SUI_RPC_URL || 'https://sui-rpc.publicnode.com');
    logSui('Fetching latest transfers…', `limit=${limitPerDirection}/direction`);

    const [transfers, suiLimit] = await Promise.all([
        getLatestSuiTransfers(wallet, limitPerDirection),
        fetchSuiLimit(),
    ]);

    printTransfersToTerminal(wallet, transfers, suiLimit);
    return { transfers, suiLimit };
}

const isDirectRun =
    process.argv[1] && process.argv[1].replace(/\\/g, '/').includes('suiCheck.js');

if (isDirectRun) {
    const address = process.argv[2]?.trim() || SUI_TEST_ADDRESS;

    if (!address) {
        console.error('[SUI] Set SUI_TEST_ADDRESS in suiCheck.js or pass an address argument.');
        process.exit(1);
    }

    previewSuiWallet(address)
        .then(() => process.exit(0))
        .catch((error) => {
            console.error('[SUI] Failed:', error.message || error);
            process.exit(1);
        });
}
