/**
 * Tatum-based TRX transaction fetches for a TRON account.
 * Endpoint: GET /v3/tron/transaction/account/{address}
 * Docs: https://docs.tatum.io/reference/rpc-tron
 *
 * Tatum returns raw TRON-node transactions (same shape as TronGrid), so we reuse
 * the TronGrid mappers to produce the TronScan-compatible `{ data: [...] }` shape.
 *
 * Run one address:
 *   node src/services/blockchain/tatumTronCheck.js TVyotxxafdNUC12ZQg9SAvhdf8pT5jgVgW
 *
 * Env:
 *   TATUM_API_KEY    — Tatum API key (header x-api-key)
 *   TATUM_BASE_URL   — default https://api.tatum.io
 *   TATUM_PAGE_SIZE  — txs per request (default 20, Tatum max 50)
 */
import axios from 'axios';
import { tronAddressToBase58 } from './tronGridCheck.js';

const TATUM_BASE = (process.env.TATUM_BASE_URL || 'https://api.tatum.io').replace(/\/$/, '');
const TATUM_API_KEY =
    process.env.TATUM_API_KEY || '';
const DEFAULT_PAGE_SIZE = Math.min(parseInt(process.env.TATUM_PAGE_SIZE || '20', 10) || 20, 50);

function tatumHeaders() {
    const headers = { Accept: 'application/json' };
    if (TATUM_API_KEY) {
        headers['x-api-key'] = TATUM_API_KEY;
    }
    return headers;
}

async function tatumGet(path, params = {}) {
    const response = await axios.get(`${TATUM_BASE}${path}`, {
        params,
        headers: tatumHeaders(),
        timeout: 25000,
    });
    return response.data;
}

const USDT_TRC20 = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';

/**
 * Get all transactions for a TRON account (native TRX / smart-contract calls).
 * Returns Tatum's raw response ({ transactions: [...], internalTransactions: [...] }).
 */
export async function fetchTrxViaTatum(address, { pageSize = DEFAULT_PAGE_SIZE } = {}) {
    return tatumGet(`/v3/tron/transaction/account/${address}`, {
        onlyConfirmed: true,
        pageSize,
    });
}

/**
 * Get TRC-20 transactions for a TRON account.
 * Endpoint: GET /v3/tron/transaction/account/{address}/trc20
 */
export async function fetchTrc20ViaTatum(
    address,
    { pageSize = DEFAULT_PAGE_SIZE, tokenAddress } = {},
) {
    const params = { pageSize };
    if (tokenAddress) params.tokenAddress = tokenAddress;
    return tatumGet(`/v3/tron/transaction/account/${address}/trc20`, params);
}

function extractTatumTransactions(raw) {
    if (Array.isArray(raw?.transactions)) return raw.transactions;
    if (Array.isArray(raw?.data)) return raw.data;
    if (Array.isArray(raw)) return raw;
    return [];
}

/** Tatum tx → { contract, value, from, to } (Tatum uses rawData + *AddressBase58). */
function readTatumContract(tx) {
    const contract = tx?.rawData?.contract?.[0] || tx?.raw_data?.contract?.[0];
    const value = contract?.parameter?.value || {};
    const from =
        value.ownerAddressBase58 || tronAddressToBase58(value.owner_address || value.ownerAddress || '');
    const to =
        value.toAddressBase58 || tronAddressToBase58(value.to_address || value.toAddress || '');
    return { contract, value, from, to };
}

/**
 * Map Tatum native txs → TronScan /api/transfer/trx row shape
 * ({ hash, from, to, amount sun, contract_type }). Only TransferContract (native TRX).
 */
export function mapTatumTrxToTronScan(rawList = []) {
    const out = [];
    for (const tx of rawList) {
        const { contract, value, from, to } = readTatumContract(tx);
        if (!contract || contract.type !== 'TransferContract') continue;

        const amount = Number(value.amount);
        const hash = tx.txID || tx.transaction_id;
        if (!hash || !from || !to || !Number.isFinite(amount)) continue;

        out.push({ hash, from, to, amount, contract_type: 'TransferContract' });
    }
    return out;
}

/**
 * TronScan-compatible `{ data: [...] }` for native TRX via Tatum.
 * Same output as fetchTrxTransfers (TronScan) so DB save paths are unchanged.
 */
export async function fetchTrxTransfersViaTatum(address, { limit = 15 } = {}) {
    const pageSize = Math.min(Math.max(limit, 1), 50);
    const raw = await fetchTrxViaTatum(address, { pageSize });
    const list = extractTatumTransactions(raw);
    return {
        data: mapTatumTrxToTronScan(list),
        success: true,
        source: 'tatum',
    };
}

/**
 * Map Tatum TRC20 txs → TronScan /api/transfer/trc20 row shape
 * ({ hash, from, to, amount raw, id contract }).
 * Tatum returns ALL tokens, so pass `filterContract` to keep only one (e.g. USDT).
 */
export function mapTatumTrc20ToTronScan(rawList = [], filterContract) {
    const wanted = filterContract ? String(filterContract).toLowerCase() : null;
    const out = [];
    for (const tx of rawList) {
        const contract = tx.tokenInfo?.address || tx.contract_address || '';
        if (wanted && String(contract).toLowerCase() !== wanted) continue;

        const hash = tx.txID || tx.transaction_id;
        const from = tx.from || '';
        const to = tx.to || '';
        const amount = Number(tx.value);
        if (!hash || !from || !to || !Number.isFinite(amount)) continue;

        out.push({ hash, from, to, amount, id: contract || filterContract });
    }
    return out;
}

/**
 * TronScan-compatible `{ data: [...] }` for TRC20 via Tatum (default USDT).
 * Filtered to the requested contract so amounts match the token's decimals.
 */
export async function fetchTrc20TransfersViaTatum(
    address,
    trc20Id = USDT_TRC20,
    { limit = 15 } = {},
) {
    const pageSize = Math.min(Math.max(limit, 1), 50);
    const raw = await fetchTrc20ViaTatum(address, { pageSize, tokenAddress: trc20Id });
    const list = extractTatumTransactions(raw);
    return {
        data: mapTatumTrc20ToTronScan(list, trc20Id),
        success: true,
        source: 'tatum',
    };
}

function sunToTrx(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n / 1e6 : null;
}

function summarizeTatumTx(tx) {
    const { contract, value, from, to } = readTatumContract(tx);
    const type = contract?.type || 'unknown';
    const amountSun = value.amount ?? value.balance ?? null;
    return {
        hash: tx.txID || tx.transaction_id || null,
        type,
        from,
        to,
        amountTrx: amountSun != null ? sunToTrx(amountSun) : null,
        blockTimestamp: tx.rawData?.timestamp || tx.raw_data?.timestamp || tx.block_timestamp || null,
        confirmed: tx.ret?.[0]?.contractRet === 'SUCCESS',
    };
}

function summarizeTatumTrc20Tx(tx) {
    const decimals = Number(tx.tokenInfo?.decimals ?? 6);
    const raw = Number(tx.value);
    const amount = Number.isFinite(raw) ? raw / 10 ** decimals : null;
    return {
        hash: tx.txID || tx.transaction_id || null,
        from: tx.from || null,
        to: tx.to || null,
        amount,
        symbol: tx.tokenInfo?.symbol || 'TRC20',
        contract: tx.tokenInfo?.address || tx.contract_address || null,
    };
}

/** Fetch + normalize native TRX + TRC20 (USDT) for one address (no DB writes). */
export async function checkAddressViaTatum(address, { pageSize = DEFAULT_PAGE_SIZE } = {}) {
    const [trxRaw, usdtRaw] = await Promise.all([
        fetchTrxViaTatum(address, { pageSize }),
        fetchTrc20ViaTatum(address, { pageSize, tokenAddress: USDT_TRC20 }),
    ]);

    const trxList = extractTatumTransactions(trxRaw);
    const usdtList = extractTatumTransactions(usdtRaw).filter(
        (tx) =>
            String(tx.tokenInfo?.address || '').toLowerCase() === USDT_TRC20.toLowerCase(),
    );

    return {
        address,
        trx: {
            count: trxList.length,
            items: trxList.map(summarizeTatumTx),
        },
        usdt: {
            count: usdtList.length,
            items: usdtList.map(summarizeTatumTrc20Tx),
        },
    };
}

function printResult(result) {
    console.log(`\n=== Tatum TRX check: ${result.address} ===`);
    console.log(`API key: ${TATUM_API_KEY ? 'set' : 'not set'}`);
    console.log(`Base: ${TATUM_BASE}`);

    console.log(`\n--- Native TRX (${result.trx.count}) ---`);
    for (const tx of result.trx.items.slice(0, 15)) {
        console.log(
            [
                (tx.hash || '').slice(0, 16) + '…',
                tx.type,
                tx.amountTrx != null ? `${tx.amountTrx} TRX` : '—',
                tx.from ? `${tx.from.slice(0, 8)}…` : '',
                tx.to ? `→ ${tx.to.slice(0, 8)}…` : '',
                tx.blockTimestamp ? new Date(tx.blockTimestamp).toISOString() : '',
            ].join(' | '),
        );
    }

    console.log(`\n--- USDT TRC20 (${result.usdt.count}) ---`);
    for (const tx of result.usdt.items.slice(0, 15)) {
        console.log(
            [
                (tx.hash || '').slice(0, 16) + '…',
                tx.amount != null ? `${tx.amount} ${tx.symbol}` : '—',
                `${(tx.from || '').slice(0, 8)}… → ${(tx.to || '').slice(0, 8)}…`,
            ].join(' | '),
        );
    }
    console.log('');
}

const isDirectRun =
    process.argv[1] && process.argv[1].replace(/\\/g, '/').includes('tatumTronCheck.js');

if (isDirectRun) {
    const address = process.argv[2]?.trim();
    if (!address || !address.startsWith('T')) {
        console.error('Usage: node src/services/blockchain/tatumTronCheck.js <T-address>');
        process.exit(1);
    }

    checkAddressViaTatum(address)
        .then((result) => {
            printResult(result);
            process.exit(0);
        })
        .catch((err) => {
            console.error('[Tatum] Failed:', err.response?.data || err.message || err);
            process.exit(1);
        });
}

export { TATUM_BASE, USDT_TRC20 };
