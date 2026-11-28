import { cryptoApiClient } from './cryptoApiClient.js';
import { HUGE_TRANSFERS_TABLE, TRANSFER_LIMITS_TABLE } from '../../config/tables.js';
import { db } from '../../config/database.js';
import { maskAddress } from '../../utils/logRedaction.js';
import {
    encryptHash,
    encryptTxParty,
    encryptContract,
    encryptedHashParam,
    encryptHugeTransferRow,
} from '../../utils/transactionCrypto.js';
import { resolveSplTokenLimit, resolveSplTokenSymbol } from './solTokenRegistry.js';
import { forEachMonitoredAddress } from '../monitoring/monitorRunner.js';

const SOL_TABLE = 'SOL';
const NETWORK = 'SOL';
const CHECKER = 'sol';
const MIN_NATIVE_AMOUNT = 0.00001;
const MIN_TOKEN_AMOUNT = 0.000001;
const ADDRESS_DELAY_MS = 5000;

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const queryAsync = (sql, params = []) =>
    new Promise((resolve, reject) => {
        db.query(sql, params, (err, results) => {
            if (err) reject(err);
            else resolve(results);
        });
    });

async function fetchTokenTransferLimits() {
    const rows = await queryAsync(`SELECT symbol, limit_value FROM ${TRANSFER_LIMITS_TABLE}`);
    const limits = {};
    for (const row of rows) limits[row.symbol] = row.limit_value;
    return limits;
}

function storageHash(signature, mintOrNative) {
    if (!mintOrNative || mintOrNative === 'native') return `${signature}#native`;
    return `${signature}#${mintOrNative}`;
}

function isWatched(address, watchedAddress) {
    return address && watchedAddress && address.toLowerCase() === watchedAddress.toLowerCase();
}

async function isDuplicate(storageKey) {
    const [solRows, hugeRows] = await Promise.all([
        queryAsync(`SELECT hash FROM ${SOL_TABLE} WHERE hash = ?`, [encryptedHashParam(storageKey)]),
        queryAsync(`SELECT hash FROM ${HUGE_TRANSFERS_TABLE} WHERE hash = ?`, [encryptedHashParam(storageKey)]),
    ]);
    return Boolean(solRows?.length || hugeRows?.length);
}

async function saveMovement({
    signature,
    sender,
    receiver,
    amount,
    tokenSymbol,
    contract_type,
    fee,
    limits,
    watchedAddress,
    mint,
    minAmount,
}) {
    if (!signature || !sender || !receiver || !Number.isFinite(amount) || amount <= 0) return false;
    if (sender.toLowerCase() === receiver.toLowerCase()) return false;
    if (amount < minAmount) return false;

    const involved =
        isWatched(sender, watchedAddress) || isWatched(receiver, watchedAddress);
    if (!involved) return false;

    const storageKey = storageHash(signature, mint);
    if (await isDuplicate(storageKey)) return false;

    const limit = mint === 'native'
        ? parseFloat(limits.SOL ?? 1)
        : resolveSplTokenLimit(tokenSymbol, contract_type, limits);

    if (amount > limit) {
        await queryAsync(
            `INSERT INTO ${HUGE_TRANSFERS_TABLE} (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            encryptHugeTransferRow({
                hash: storageKey,
                from: sender,
                to: receiver,
                network: NETWORK,
                contract_type,
                amount,
                tokenSymbol,
                fee,
            }),
        );
        console.log(
            `✓ [SOL CryptoAPI] LARGE ${tokenSymbol}: ${amount} → ${maskAddress(receiver)} (${String(signature).slice(0, 16)}…)`,
        );
        return true;
    }

    await queryAsync(
        `INSERT INTO ${SOL_TABLE} (hash, amount, \`from\`, \`to\`, tokenSymbol, contract_type, fee, network)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            encryptHash(storageKey),
            amount,
            encryptTxParty(sender, NETWORK),
            encryptTxParty(receiver, NETWORK),
            tokenSymbol,
            encryptContract(contract_type),
            fee,
            NETWORK,
        ],
    );
    console.log(
        `✓ [SOL CryptoAPI] ${tokenSymbol}: ${amount} (${String(signature).slice(0, 16)}…)`,
    );
    return true;
}

async function processTransactionItem(item, watchedAddress, limits) {
    const signature = item.signature;
    if (!signature) return { native: 0, token: 0 };

    const fee = parseFloat(item.fee?.amount ?? item.fee ?? 0.000005) || 0.000005;
    let native = 0;
    let token = 0;

    for (const movement of item.nativeMovements || []) {
        const saved = await saveMovement({
            signature,
            sender: movement.senderAddress,
            receiver: movement.recipientAddress,
            amount: parseFloat(movement.amount) || 0,
            tokenSymbol: 'SOL',
            contract_type: 'native',
            fee,
            limits,
            watchedAddress,
            mint: 'native',
            minAmount: MIN_NATIVE_AMOUNT,
        });
        if (saved) native++;
    }

    for (const movement of item.tokenMovements || []) {
        const mint = movement.contractAddress;
        const symbol = resolveSplTokenSymbol(mint, movement);
        const saved = await saveMovement({
            signature,
            sender: movement.senderAddress,
            receiver: movement.recipientAddress,
            amount: parseFloat(movement.amount) || 0,
            tokenSymbol: symbol,
            contract_type: mint || symbol,
            fee,
            limits,
            watchedAddress,
            mint: mint || symbol,
            minAmount: MIN_TOKEN_AMOUNT,
        });
        if (saved) token++;
    }

    return { native, token };
}

async function getSolanaTransactions(address, limits, context = 'transacteller', limit = 10, startingAfter = null) {
    if (!process.env.BTC_API_KEY) {
        throw new Error('[SOL CryptoAPI] BTC_API_KEY is not set in .env');
    }

    let path = `/addresses-latest/solana/mainnet/${address}/transactions?context=${context}&limit=${limit}`;
    if (startingAfter) path += `&startingAfter=${startingAfter}`;

    try {
        const response = await cryptoApiClient.get(path);
        const items = response.data?.data?.items || [];
        let nativeSaved = 0;
        let tokenSaved = 0;

        for (const item of items) {
            const counts = await processTransactionItem(item, address, limits);
            nativeSaved += counts.native;
            tokenSaved += counts.token;
        }

        if (items.length) {
            console.log(
                `[SOL CryptoAPI] ${maskAddress(address)} — ${items.length} tx(s), saved native=${nativeSaved} token=${tokenSaved}`,
            );
        }

        return response.data;
    } catch (error) {
        if (error.response?.status === 429) {
            console.log('[SOL CryptoAPI] Rate limit exceeded, waiting for retry...');
            await delay(2000);
            return getSolanaTransactions(address, limits, context, limit, startingAfter);
        }
        console.error('[SOL CryptoAPI] Error fetching Solana transactions:', error.response?.data || error.message);
        throw error;
    }
}

async function startMonitoring() {
    console.log('[SOL CryptoAPI] Starting monitoring cycle...');
    const limits = await fetchTokenTransferLimits();
    const { checked, failed } = await forEachMonitoredAddress(
        { network: NETWORK, checker: CHECKER, delayMs: ADDRESS_DELAY_MS, concurrency: 1 },
        async (address) => {
            console.log(`[SOL CryptoAPI] Address poll ${maskAddress(address)}`);
            await getSolanaTransactions(address, limits);
        },
    );
    if (checked === 0) {
        console.log('[SOL CryptoAPI] No SOL addresses in monitoring table');
    } else {
        console.log(`[SOL CryptoAPI] Monitoring cycle completed — checked=${checked} failed=${failed}`);
    }
}

/** One-shot cycle — for scripts/test-sol-monitor.js */
export async function runSolMonitoringCycle() {
    await startMonitoring();
}

export const initSolCryptoAPI = (cycle = parseInt(process.env.SOL_CYCLE_GAP_MS || '1800000', 10) || 1800000) => {
    console.log(`[SOL CryptoAPI] init: native SOL + SPL tokens, cycleMs=${cycle}`);
    setInterval(() => {
        void startMonitoring();
    }, cycle);
    setTimeout(() => {
        void startMonitoring();
    }, 2500);
};
