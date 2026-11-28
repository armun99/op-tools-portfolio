/**
 * TronGrid-based TRX + USDT (TRC20) fetches.
 * Used for manual testing and as TronScan fallback (see tronscanClient.js).
 *
 * Run one address:
 *   node src/services/blockchain/tronGridCheck.js TVyotxxafdNUC12ZQg9SAvhdf8pT5jgVgW
 *
 * Optional env:
 *   TRONGRID_API_KEY   — TronGrid pro key (header TRON-PRO-API-KEY)
 *   TRONGRID_BASE_URL  — default https://api.trongrid.io
 *   TRONGRID_LIMIT     — txs per request (default 20)
 *   TRONGRID_FALLBACK  — set to "false" to disable TronScan→TronGrid fallback
 */
import axios from 'axios';
import crypto from 'crypto';

const TRONGRID_BASE = (process.env.TRONGRID_BASE_URL || 'https://api.trongrid.io').replace(/\/$/, '');
const TRONGRID_API_KEY = process.env.TRONGRID_API_KEY || process.env.TRON_API_KEY || '';
const USDT_TRC20 = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';
const DEFAULT_LIMIT = parseInt(process.env.TRONGRID_LIMIT || '20', 10);

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function trongridHeaders() {
    const headers = { Accept: 'application/json' };
    if (TRONGRID_API_KEY) {
        headers['TRON-PRO-API-KEY'] = TRONGRID_API_KEY;
    }
    return headers;
}

async function trongridGet(path, params = {}) {
    const url = `${TRONGRID_BASE}${path}`;
    const response = await axios.get(url, {
        params,
        headers: trongridHeaders(),
        timeout: 25000,
    });
    return response.data;
}

function base58Encode(buffer) {
    let zeros = 0;
    while (zeros < buffer.length && buffer[zeros] === 0) zeros += 1;

    const digits = [0];
    for (let i = zeros; i < buffer.length; i++) {
        let carry = buffer[i];
        for (let j = 0; j < digits.length; j++) {
            carry += digits[j] << 8;
            digits[j] = carry % 58;
            carry = (carry / 58) | 0;
        }
        while (carry > 0) {
            digits.push(carry % 58);
            carry = (carry / 58) | 0;
        }
    }

    let result = '1'.repeat(zeros);
    for (let i = digits.length - 1; i >= 0; i--) {
        result += BASE58_ALPHABET[digits[i]];
    }
    return result;
}

/** Tron hex address (41…) or already-base58 → base58. */
export function tronAddressToBase58(address) {
    if (!address || typeof address !== 'string') return '';
    const trimmed = address.trim();
    if (trimmed.startsWith('T') && trimmed.length >= 34) return trimmed;

    const hex = trimmed.replace(/^0x/i, '');
    if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length % 2 !== 0) return trimmed;

    const payload = Buffer.from(hex, 'hex');
    const hash1 = crypto.createHash('sha256').update(payload).digest();
    const hash2 = crypto.createHash('sha256').update(hash1).digest();
    return base58Encode(Buffer.concat([payload, hash2.subarray(0, 4)]));
}

/** Recent native TRX transfers for an address (confirmed). */
export async function fetchTrxViaTronGrid(address, { limit = DEFAULT_LIMIT } = {}) {
    return trongridGet(`/v1/accounts/${address}/transactions`, {
        only_confirmed: true,
        only_to: false,
        only_from: false,
        limit,
        order_by: 'block_timestamp,desc',
    });
}

/** Recent TRC20 transfers (default USDT) for an address. */
export async function fetchTrc20ViaTronGrid(
    address,
    contractAddress = USDT_TRC20,
    { limit = DEFAULT_LIMIT } = {},
) {
    return trongridGet(`/v1/accounts/${address}/transactions/trc20`, {
        only_confirmed: true,
        limit,
        contract_address: contractAddress,
        order_by: 'block_timestamp,desc',
    });
}

/**
 * Map TronGrid native txs → TronScan /api/transfer/trx row shape
 * ({ hash, from, to, amount sun, contract_type }).
 */
export function mapTronGridTrxToTronScan(rawList = []) {
    const out = [];
    for (const tx of rawList) {
        const contract = tx?.raw_data?.contract?.[0];
        if (!contract || contract.type !== 'TransferContract') continue;

        const value = contract.parameter?.value || {};
        const from = tronAddressToBase58(value.owner_address || value.ownerAddress || '');
        const to = tronAddressToBase58(value.to_address || value.toAddress || '');
        const amount = Number(value.amount);
        const hash = tx.txID || tx.transaction_id;
        if (!hash || !from || !to || !Number.isFinite(amount)) continue;

        out.push({
            hash,
            from,
            to,
            amount,
            contract_type: 'TransferContract',
        });
    }
    return out;
}

/**
 * Map TronGrid TRC20 txs → TronScan /api/transfer/trc20 row shape
 * ({ hash, from, to, amount raw, id contract }).
 */
export function mapTronGridTrc20ToTronScan(rawList = [], fallbackContract = USDT_TRC20) {
    const out = [];
    for (const tx of rawList) {
        const hash = tx.transaction_id || tx.txID;
        const from = tx.from || '';
        const to = tx.to || '';
        const amount = Number(tx.value);
        const id = tx.token_info?.address || tx.contract_address || fallbackContract;
        if (!hash || !from || !to || !Number.isFinite(amount)) continue;

        out.push({ hash, from, to, amount, id });
    }
    return out;
}

/** TronScan-compatible `{ data: [...] }` for native TRX via TronGrid. */
export async function fetchTrxTransfersViaTronGrid(address, { limit = 15 } = {}) {
    const raw = await fetchTrxViaTronGrid(address, { limit });
    const list = Array.isArray(raw?.data) ? raw.data : [];
    return {
        data: mapTronGridTrxToTronScan(list),
        success: raw?.success !== false,
        source: 'trongrid',
    };
}

/** TronScan-compatible `{ data: [...] }` for TRC20 via TronGrid. */
export async function fetchTrc20TransfersViaTronGrid(
    address,
    trc20Id = USDT_TRC20,
    { limit = 15 } = {},
) {
    const raw = await fetchTrc20ViaTronGrid(address, trc20Id, { limit });
    const list = Array.isArray(raw?.data) ? raw.data : [];
    return {
        data: mapTronGridTrc20ToTronScan(list, trc20Id),
        success: raw?.success !== false,
        source: 'trongrid',
    };
}

function sunToTrx(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return null;
    return n / 1e6;
}

function summarizeTrxTx(tx) {
    const contract = tx?.raw_data?.contract?.[0];
    const type = contract?.type || 'unknown';
    const value = contract?.parameter?.value || {};
    const amountSun = value.amount ?? value.balance ?? null;
    return {
        hash: tx.txID || tx.transaction_id || null,
        type,
        from: tronAddressToBase58(value.owner_address || value.ownerAddress || ''),
        to: tronAddressToBase58(value.to_address || value.toAddress || ''),
        amountSun,
        amountTrx: amountSun != null ? sunToTrx(amountSun) : null,
        blockTimestamp: tx.block_timestamp || null,
        confirmed: tx.ret?.[0]?.contractRet === 'SUCCESS' || tx.confirmed === true,
    };
}

function summarizeTrc20Tx(tx) {
    const decimals = Number(tx.token_info?.decimals ?? 6);
    const raw = Number(tx.value);
    const amount = Number.isFinite(raw) ? raw / 10 ** decimals : null;
    return {
        hash: tx.transaction_id || tx.txID || null,
        from: tx.from || null,
        to: tx.to || null,
        amount,
        symbol: tx.token_info?.symbol || 'TRC20',
        contract: tx.token_info?.address || tx.contract_address || null,
        blockTimestamp: tx.block_timestamp || null,
    };
}

/** Fetch + normalize TRX + USDT for one address (no DB writes). */
export async function checkAddressViaTronGrid(address, { limit = DEFAULT_LIMIT } = {}) {
    const [trxRaw, usdtRaw] = await Promise.all([
        fetchTrxViaTronGrid(address, { limit }),
        fetchTrc20ViaTronGrid(address, USDT_TRC20, { limit }),
    ]);

    const trxList = Array.isArray(trxRaw?.data) ? trxRaw.data : [];
    const usdtList = Array.isArray(usdtRaw?.data) ? usdtRaw.data : [];

    return {
        address,
        trx: {
            success: trxRaw?.success !== false,
            count: trxList.length,
            items: trxList.map(summarizeTrxTx),
            rawMeta: { fingerprint: trxRaw?.meta?.fingerprint || null },
        },
        usdt: {
            success: usdtRaw?.success !== false,
            count: usdtList.length,
            items: usdtList.map(summarizeTrc20Tx),
            rawMeta: { fingerprint: usdtRaw?.meta?.fingerprint || null },
        },
    };
}

function printResult(result) {
    console.log(`\n=== TronGrid check: ${result.address} ===`);
    console.log(`API key: ${TRONGRID_API_KEY ? 'set' : 'not set (public rate limits apply)'}`);
    console.log(`Base: ${TRONGRID_BASE}`);

    console.log(`\n--- Native TRX (${result.trx.count}) ---`);
    for (const tx of result.trx.items.slice(0, 10)) {
        console.log(
            [
                tx.hash?.slice(0, 16) + '…',
                tx.type,
                tx.amountTrx != null ? `${tx.amountTrx} TRX` : '—',
                tx.from ? `${tx.from.slice(0, 8)}…` : '',
                tx.to ? `→ ${tx.to.slice(0, 8)}…` : '',
                tx.blockTimestamp ? new Date(tx.blockTimestamp).toISOString() : '',
            ].join(' | '),
        );
    }

    console.log(`\n--- USDT TRC20 (${result.usdt.count}) ---`);
    for (const tx of result.usdt.items.slice(0, 10)) {
        console.log(
            [
                tx.hash?.slice(0, 16) + '…',
                tx.amount != null ? `${tx.amount} ${tx.symbol}` : '—',
                `${(tx.from || '').slice(0, 8)}… → ${(tx.to || '').slice(0, 8)}…`,
                tx.blockTimestamp ? new Date(tx.blockTimestamp).toISOString() : '',
            ].join(' | '),
        );
    }
    console.log('');
}

const isDirectRun =
    process.argv[1] && process.argv[1].replace(/\\/g, '/').includes('tronGridCheck.js');

if (isDirectRun) {
    const address = process.argv[2]?.trim();
    if (!address || !address.startsWith('T')) {
        console.error('Usage: node src/services/blockchain/tronGridCheck.js <T-address>');
        process.exit(1);
    }

    checkAddressViaTronGrid(address)
        .then((result) => {
            printResult(result);
            process.exit(0);
        })
        .catch((err) => {
            console.error('[TronGrid] Failed:', err.response?.data || err.message || err);
            process.exit(1);
        });
}

export { USDT_TRC20, TRONGRID_BASE };
