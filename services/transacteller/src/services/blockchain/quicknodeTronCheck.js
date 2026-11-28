/**
 * QuickNode TRON provider (TRX + USDT TRC20).
 *
 * QuickNode's TRON endpoint is a full node (HTTP /wallet + JSON-RPC).
 * It does NOT expose TronGrid-style /v1 account-history APIs, so we scan
 * recent solidified blocks and filter transfers for the watched address.
 *
 * That makes this ideal as a fallback for *new* activity (last few minutes),
 * not as a full historical indexer. TronScan / TronGrid / Tatum still cover history.
 *
 * Run one address:
 *   node src/services/blockchain/quicknodeTronCheck.js TVyotxxafdNUC12ZQg9SAvhdf8pT5jgVgW
 *
 * Env:
 *   QUICKNODE_TRON_URL     — base URL (with or without /jsonrpc)
 *   QUICKNODE_LOOKBACK     — blocks to scan on cold start (default 40 ≈ 2 min)
 *   QUICKNODE_FALLBACK     — set "false" to disable in tronscanClient
 *   QUICKNODE_PRIMARY      — set "false" to disable shared scan as primary TRON loop
 */
import axios from 'axios';
import { tronAddressToBase58 } from './tronGridCheck.js';

const USDT_TRC20 = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';
const TRANSFER_SELECTOR = 'a9059cbb';
const LOOKBACK = Math.max(5, parseInt(process.env.QUICKNODE_LOOKBACK || '40', 10) || 40);
const BLOCK_FETCH_CONCURRENCY = Math.max(1, parseInt(process.env.QUICKNODE_BLOCK_CONCURRENCY || '2', 10) || 2);
const CACHE_TTL_MS = Math.max(3000, parseInt(process.env.QUICKNODE_CACHE_TTL_MS || '15000', 10) || 15000);
const BLOCK_RETRY = Math.max(0, parseInt(process.env.QUICKNODE_BLOCK_RETRIES || '2', 10) || 2);

function normalizeQuicknodeBase(url) {
    const raw = String(url || '').trim().replace(/\/$/, '');
    if (!raw) return '';
    return raw.replace(/\/jsonrpc$/i, '');
}

const QUICKNODE_BASE = normalizeQuicknodeBase(
    process.env.QUICKNODE_TRON_URL ||
        'https://soft-chaotic-bush.tron-mainnet.quiknode.pro/28cafb4cae208d59fd9bf388bf0a2c9a327bd861',
);

async function quicknodePost(path, body = {}) {
    if (!QUICKNODE_BASE) {
        throw new Error('QUICKNODE_TRON_URL is not set');
    }

    let lastError;
    for (let attempt = 0; attempt <= BLOCK_RETRY; attempt++) {
        try {
            const response = await axios.post(`${QUICKNODE_BASE}${path}`, body, {
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                timeout: 25000,
            });
            return response.data;
        } catch (error) {
            lastError = error;
            const status = error.response?.status;
            if ((status === 429 || status === 503) && attempt < BLOCK_RETRY) {
                await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
                continue;
            }
            throw error;
        }
    }
    throw lastError;
}

/** Decode TRC20 transfer(address,uint256) calldata → { toBase58, amount }. */
function decodeTransferData(dataHex) {
    const data = String(dataHex || '').replace(/^0x/i, '').toLowerCase();
    if (!data.startsWith(TRANSFER_SELECTOR) || data.length < 8 + 64 + 64) return null;

    const toWord = data.slice(8, 8 + 64);
    const amountWord = data.slice(8 + 64, 8 + 64 + 64);

    let toHex;
    // TRON sometimes embeds 41+20 bytes inside the 32-byte word.
    if (toWord.slice(22, 24) === '41') {
        toHex = toWord.slice(22);
    } else {
        toHex = `41${toWord.slice(24)}`;
    }

    const amount = Number(BigInt(`0x${amountWord}`));
    const to = tronAddressToBase58(toHex);
    if (!to || !Number.isFinite(amount)) return null;
    return { to, amount };
}

/**
 * Shared recent-block cache so concurrent address checks in one sweep
 * don't re-download the same blocks. Subsequent sweeps only fetch NEW blocks
 * since the last tip (plus a small overlap for reorg safety).
 */
let blockCache = {
    tip: 0,
    fetchedAt: 0,
    /** @type {Map<number, any>} */
    blocks: new Map(),
    /** @type {Promise<Map<number, any>> | null} */
    inflight: null,
};

/** Last tip fully processed by the multi-address scanner. */
let lastScannedTip = 0;
const REORG_OVERLAP = Math.max(0, parseInt(process.env.QUICKNODE_REORG_OVERLAP || '3', 10) || 3);

async function fetchBlock(num) {
    return quicknodePost('/walletsolidity/getblockbynum', { num, visible: true });
}

async function fetchBlocksRange(fromNum, toNum) {
    if (toNum < fromNum) return new Map();

    const nums = [];
    for (let n = toNum; n >= fromNum; n--) nums.push(n);

    /** @type {Map<number, any>} */
    const blocks = new Map();
    let next = 0;

    async function worker() {
        while (next < nums.length) {
            const n = nums[next++];
            try {
                const block = await fetchBlock(n);
                if (block?.transactions) blocks.set(n, block);
            } catch (err) {
                console.warn(`[QuickNode] block ${n} fetch failed:`, err.message);
            }
            // Discover plan is easily rate-limited — pace block requests.
            await new Promise((r) => setTimeout(r, 120));
        }
    }

    await Promise.all(
        Array.from({ length: Math.min(BLOCK_FETCH_CONCURRENCY, nums.length) }, () => worker()),
    );
    return blocks;
}

/**
 * Load recent blocks. First call uses full lookback; later calls only fetch
 * blocks after lastScannedTip (minus reorg overlap), capped by lookback.
 */
async function loadRecentBlocks(lookback = LOOKBACK, { forceFull = false } = {}) {
    const now = Date.now();
    if (!forceFull && blockCache.blocks.size > 0 && now - blockCache.fetchedAt < CACHE_TTL_MS) {
        return blockCache.blocks;
    }
    if (blockCache.inflight) return blockCache.inflight;

    blockCache.inflight = (async () => {
        const tipBlock = await quicknodePost('/walletsolidity/getnowblock', { visible: true });
        const tip = tipBlock?.block_header?.raw_data?.number;
        if (!Number.isFinite(tip)) throw new Error('QuickNode: could not read tip block number');

        let fromNum;
        if (!forceFull && lastScannedTip > 0 && tip > lastScannedTip) {
            fromNum = Math.max(tip - lookback + 1, lastScannedTip - REORG_OVERLAP + 1);
        } else if (!forceFull && lastScannedTip > 0 && tip === lastScannedTip) {
            // Nothing new — reuse cache if present, else tiny window.
            if (blockCache.blocks.size > 0) {
                blockCache.fetchedAt = Date.now();
                return blockCache.blocks;
            }
            fromNum = Math.max(0, tip - REORG_OVERLAP);
        } else {
            fromNum = Math.max(0, tip - lookback + 1);
        }

        const blocks = await fetchBlocksRange(fromNum, tip);

        blockCache = {
            tip,
            fetchedAt: Date.now(),
            blocks,
            inflight: null,
        };
        return blocks;
    })();

    try {
        return await blockCache.inflight;
    } finally {
        blockCache.inflight = null;
    }
}

function pushUnique(list, tx, limit) {
    if (list.some((t) => t.hash === tx.hash)) return;
    list.push(tx);
    if (list.length > limit) list.length = limit;
}

/**
 * ONE block download → match against ALL watched addresses.
 * Returns Map(addressLower → { trx: [], usdt: [] }) plus scan metadata.
 *
 * @param {string[]} addresses
 * @param {{ trc20Id?: string, limitPerAddress?: number, forceFull?: boolean }} [options]
 */
export async function scanWatchedAddressesViaQuicknode(
    addresses = [],
    { trc20Id = USDT_TRC20, limitPerAddress = 50, forceFull = false } = {},
) {
    const watched = new Map();
    for (const raw of addresses) {
        if (!raw) continue;
        watched.set(String(raw).toLowerCase(), String(raw));
    }
    if (watched.size === 0) {
        return { tip: 0, blocksScanned: 0, lookback: LOOKBACK, byAddress: new Map() };
    }

    const blocks = await loadRecentBlocks(LOOKBACK, { forceFull });
    const wantedContract = String(trc20Id || USDT_TRC20).toLowerCase();

    /** @type {Map<string, { trx: any[], usdt: any[] }>} */
    const byAddress = new Map();
    for (const key of watched.keys()) {
        byAddress.set(key, { trx: [], usdt: [] });
    }

    const nums = [...blocks.keys()].sort((a, b) => b - a);
    for (const n of nums) {
        const block = blocks.get(n);
        for (const tx of block.transactions || []) {
            const contract = tx?.raw_data?.contract?.[0];
            if (!contract) continue;
            const hash = tx.txID;
            if (!hash) continue;

            if (contract.type === 'TransferContract') {
                const value = contract.parameter?.value || {};
                const from = value.owner_address || '';
                const to = value.to_address || '';
                const amount = Number(value.amount);
                if (!from || !to || !Number.isFinite(amount)) continue;

                const row = {
                    hash,
                    from,
                    to,
                    amount,
                    contract_type: 'TransferContract',
                };
                const fromKey = from.toLowerCase();
                const toKey = to.toLowerCase();
                if (byAddress.has(fromKey)) pushUnique(byAddress.get(fromKey).trx, row, limitPerAddress);
                if (byAddress.has(toKey) && toKey !== fromKey) {
                    pushUnique(byAddress.get(toKey).trx, row, limitPerAddress);
                }
                continue;
            }

            if (contract.type === 'TriggerSmartContract') {
                const value = contract.parameter?.value || {};
                const contractAddr = String(value.contract_address || '');
                if (contractAddr.toLowerCase() !== wantedContract) continue;

                const decoded = decodeTransferData(value.data);
                if (!decoded) continue;

                const from = value.owner_address || '';
                const to = decoded.to;
                if (!from || !to) continue;

                const row = {
                    hash,
                    from,
                    to,
                    amount: decoded.amount,
                    id: contractAddr || trc20Id,
                };
                const fromKey = from.toLowerCase();
                const toKey = to.toLowerCase();
                if (byAddress.has(fromKey)) pushUnique(byAddress.get(fromKey).usdt, row, limitPerAddress);
                if (byAddress.has(toKey) && toKey !== fromKey) {
                    pushUnique(byAddress.get(toKey).usdt, row, limitPerAddress);
                }
            }
        }
    }

    lastScannedTip = blockCache.tip || lastScannedTip;

    return {
        tip: blockCache.tip,
        blocksScanned: blocks.size,
        lookback: LOOKBACK,
        byAddress,
        source: 'quicknode',
    };
}

/** TronScan-compatible `{ data: [...] }` for native TRX via QuickNode recent blocks. */
export async function fetchTrxTransfersViaQuicknode(address, { limit = 15 } = {}) {
    const result = await scanWatchedAddressesViaQuicknode([address], {
        limitPerAddress: limit,
    });
    const bucket = result.byAddress.get(String(address).toLowerCase());
    return {
        data: bucket?.trx || [],
        success: true,
        source: 'quicknode',
        lookback: result.lookback,
        tip: result.tip,
    };
}

/** TronScan-compatible `{ data: [...] }` for TRC20 (default USDT) via QuickNode recent blocks. */
export async function fetchTrc20TransfersViaQuicknode(
    address,
    trc20Id = USDT_TRC20,
    { limit = 15 } = {},
) {
    const result = await scanWatchedAddressesViaQuicknode([address], {
        trc20Id,
        limitPerAddress: limit,
    });
    const bucket = result.byAddress.get(String(address).toLowerCase());
    return {
        data: bucket?.usdt || [],
        success: true,
        source: 'quicknode',
        lookback: result.lookback,
        tip: result.tip,
    };
}

export async function checkAddressViaQuicknode(address, { limit = 15 } = {}) {
    const [trx, usdt] = await Promise.all([
        fetchTrxTransfersViaQuicknode(address, { limit }),
        fetchTrc20TransfersViaQuicknode(address, USDT_TRC20, { limit }),
    ]);
    return { address, trx, usdt };
}

function printResult(result) {
    console.log(`\n=== QuickNode TRX check: ${result.address} ===`);
    console.log(`Base: ${QUICKNODE_BASE}`);
    console.log(`Lookback: ${LOOKBACK} blocks | tip: ${result.trx.tip}`);

    console.log(`\n--- Native TRX (${result.trx.data.length}) ---`);
    for (const tx of result.trx.data.slice(0, 15)) {
        console.log(
            `${tx.hash.slice(0, 16)}… | ${(tx.amount / 1e6).toFixed(6)} TRX | ${tx.from.slice(0, 8)}… → ${tx.to.slice(0, 8)}…`,
        );
    }

    console.log(`\n--- USDT TRC20 (${result.usdt.data.length}) ---`);
    for (const tx of result.usdt.data.slice(0, 15)) {
        console.log(
            `${tx.hash.slice(0, 16)}… | ${(tx.amount / 1e6).toFixed(6)} USDT | ${tx.from.slice(0, 8)}… → ${tx.to.slice(0, 8)}…`,
        );
    }
    console.log('');
}

const isDirectRun =
    process.argv[1] && process.argv[1].replace(/\\/g, '/').includes('quicknodeTronCheck.js');

if (isDirectRun) {
    const address = process.argv[2]?.trim();
    if (!address || !address.startsWith('T')) {
        console.error('Usage: node src/services/blockchain/quicknodeTronCheck.js <T-address>');
        process.exit(1);
    }

    checkAddressViaQuicknode(address)
        .then((result) => {
            printResult(result);
            process.exit(0);
        })
        .catch((err) => {
            console.error('[QuickNode] Failed:', err.response?.data || err.message || err);
            process.exit(1);
        });
}

export { QUICKNODE_BASE, USDT_TRC20, LOOKBACK };
