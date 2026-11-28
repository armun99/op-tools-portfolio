import axios from 'axios';
import { waitOutSnapshotQuietWindow } from '@op-tools/snapshot-quiet-window';
import { config } from '../db/config/config.js';

/** Etherscan API V2 multichain — one key (ETH_SCAN_API_KEY) for all networks. */
const EVM_CHAIN_IDS = {
    ETH: 1,
    BNB: 56,
    ARB: 42161,
    MATIC: 137,
    OP: 10,
    SONIC: 146,
};

const ETHERSCAN_V2_URL = 'https://api.etherscan.io/v2/api';
const EVM_MIN_GAP_MS = 350;
const EVM_MAX_RETRIES = 4;

/** Space TronScan calls — free tier is easy to trip when many monitors start together. */
const TRON_MIN_GAP_MS = 1200;

const TRON_API_KEYS = [
    ...(process.env.TRONSCAN_API_KEYS || ''),
    ...(process.env.TRON_API_KEYS || ''),
]
    .join(',')
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);

let tronKeyIndex = 0;
/** @type {Promise<void>} */
let evmQueue = Promise.resolve();
let lastEvmCallAt = 0;
/** @type {Promise<void>} */
let tronQueue = Promise.resolve();
let lastTronCallAt = 0;

function nextTronKey() {
    if (TRON_API_KEYS.length === 0) return '';
    const key = TRON_API_KEYS[tronKeyIndex % TRON_API_KEYS.length];
    tronKeyIndex += 1;
    return key;
}

function tronHeaders() {
    const key = nextTronKey();
    return {
        ...(key ? { 'TRON-API-Key': key } : {}),
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; BalanceGuard/1.0)',
    };
}

function etherscanKey() {
    return config.apis.etherscanKey || process.env.ETH_SCAN_API_KEY || process.env.ETHERSCAN_KEY || '';
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseEvmRawBalance(result) {
    if (result == null || result === '') return null;
    if (typeof result === 'string' && /[a-zA-Z]/.test(result) && !/^\d+$/.test(result)) {
        return null;
    }
    const value = Number(result);
    return Number.isFinite(value) ? value : null;
}

function isRateLimited(message, result) {
    const text = `${message || ''} ${result || ''}`.toLowerCase();
    return text.includes('rate limit') || text.includes('max calls');
}

/**
 * Serialize EVM calls and space them out so free/pro rate limits aren't hit
 * when many monitors start together.
 */
function enqueueEvm(task) {
    const run = evmQueue.then(async () => {
        await waitOutSnapshotQuietWindow('BalanceGuard/EVM');
        const wait = Math.max(0, EVM_MIN_GAP_MS - (Date.now() - lastEvmCallAt));
        if (wait > 0) await sleep(wait);
        lastEvmCallAt = Date.now();
        return task();
    });
    evmQueue = run.then(
        () => undefined,
        () => undefined,
    );
    return run;
}

/**
 * Serialize TronScan requests so N TRX monitors don't all hit the API at once
 * (startup / reconcile looks like "two workers" and trips 429).
 */
function enqueueTron(task) {
    const run = tronQueue.then(async () => {
        const wait = Math.max(0, TRON_MIN_GAP_MS - (Date.now() - lastTronCallAt));
        if (wait > 0) await sleep(wait);
        lastTronCallAt = Date.now();
        return task();
    });
    tronQueue = run.then(
        () => undefined,
        () => undefined,
    );
    return run;
}

function assertNotTronRateLimited(response) {
    const status = response?.status;
    const body = response?.data;
    const message = typeof body === 'string' ? body : JSON.stringify(body ?? '');
    if (status === 429 || isRateLimited(message, body?.message || body?.result)) {
        const err = new Error('TronScan rate limit');
        err.response = { status: 429, data: body };
        throw err;
    }
}

/** Etherscan API V2 only (V1 endpoints are fully deprecated). */
async function evmScanRequest(network, params) {
    const apiKey = etherscanKey();
    if (!apiKey) {
        throw new Error('ETH_SCAN_API_KEY is not set in .env');
    }

    const chainId = EVM_CHAIN_IDS[network];
    if (!chainId) throw new Error(`Unsupported EVM network: ${network}`);

    return enqueueEvm(async () => {
        let lastError = `Etherscan v2 failed for ${network}`;

        for (let attempt = 1; attempt <= EVM_MAX_RETRIES; attempt += 1) {
            try {
                const response = await axios.get(ETHERSCAN_V2_URL, {
                    params: { chainid: chainId, ...params, apikey: apiKey },
                    timeout: 15000,
                });

                const raw = parseEvmRawBalance(response.data?.result);
                if (response.data?.status === '1' && raw != null) {
                    return raw;
                }

                const message = response.data?.message || 'NOTOK';
                const result = response.data?.result;
                lastError = [message, typeof result === 'string' ? result : null]
                    .filter(Boolean)
                    .join(' — ');

                if (isRateLimited(message, result) && attempt < EVM_MAX_RETRIES) {
                    const backoff = 1000 * attempt;
                    console.warn(
                        `[BalanceGuard] Etherscan rate limit (${network}) — retry ${attempt}/${EVM_MAX_RETRIES} in ${backoff}ms`,
                    );
                    await sleep(backoff);
                    continue;
                }

                throw new Error(lastError);
            } catch (error) {
                if (error.response || error.code) {
                    lastError = error.response?.data?.result
                        || error.response?.data?.message
                        || error.message
                        || lastError;
                } else if (error.message) {
                    throw error;
                }

                if (isRateLimited(lastError) && attempt < EVM_MAX_RETRIES) {
                    const backoff = 1000 * attempt;
                    console.warn(
                        `[BalanceGuard] Etherscan rate limit (${network}) — retry ${attempt}/${EVM_MAX_RETRIES} in ${backoff}ms`,
                    );
                    await sleep(backoff);
                    continue;
                }

                throw new Error(lastError);
            }
        }

        throw new Error(lastError);
    });
}

async function fetchEvmNative(network, address, decimals = 18) {
    const raw = await evmScanRequest(network, {
        module: 'account',
        action: 'balance',
        address,
        tag: 'latest',
    });
    return raw / 10 ** decimals;
}

async function fetchEvmToken(network, address, contractAddress, decimals) {
    if (!contractAddress) throw new Error('Contract address is required for EVM tokens');

    const raw = await evmScanRequest(network, {
        module: 'account',
        action: 'tokenbalance',
        contractaddress: contractAddress.trim().toLowerCase(),
        address,
        tag: 'latest',
    });
    return raw / 10 ** decimals;
}

function sonicscanKey() {
    return process.env.SONICSCAN_API_KEY || '';
}

function suiApiKey() {
    return process.env.SUI_API_KEY || '';
}

function solanaRpcUrl() {
    return process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
}

async function fetchSonicNative(address, decimals = 18) {
    // Prefer unified Etherscan v2 (chainid 146); fall back to SonicScan if no key.
    if (etherscanKey()) {
        return fetchEvmNative('SONIC', address, decimals);
    }

    const apiKey = sonicscanKey();
    const url = `https://api.sonicscan.org/api?module=account&action=balance&address=${address}&apikey=${apiKey}`;
    const response = await axios.get(url, { timeout: 15000 });

    if (!response.data?.result) {
        throw new Error('SonicScan balance request failed');
    }

    return Number(response.data.result) / 10 ** decimals;
}

async function fetchTrxNative(address, decimals = 6) {
    return enqueueTron(async () => {
        const response = await axios.get(
            `https://apilist.tronscanapi.com/api/account?address=${address}`,
            { headers: tronHeaders(), timeout: 15000, validateStatus: () => true },
        );
        assertNotTronRateLimited(response);

        const balanceSun = response.data?.balance;
        if (balanceSun == null) {
            throw new Error('TronScan native balance request failed');
        }

        return Number(balanceSun) / 10 ** decimals;
    });
}

async function fetchTrxToken(address, contractAddress, decimals, symbol) {
    if (!contractAddress && !symbol) {
        throw new Error('Contract address or symbol is required for TRX tokens');
    }

    return enqueueTron(async () => {
        const response = await axios.get(
            'https://apilist.tronscanapi.com/api/account/token_asset_overview',
            {
                params: { address },
                headers: tronHeaders(),
                timeout: 15000,
                validateStatus: () => true,
            },
        );
        assertNotTronRateLimited(response);

        const tokens = response.data?.data;
        if (!Array.isArray(tokens)) {
            throw new Error('TronScan token_asset_overview returned invalid data');
        }

        const contract = contractAddress?.trim();
        const sym = symbol?.trim()?.toUpperCase();

        const match = tokens.find((token) => {
            const id = String(token.tokenId || token.contractAddress || '').trim();
            const abbr = String(token.tokenAbbr || token.tokenName || '').trim().toUpperCase();
            if (contract && id.toLowerCase() === contract.toLowerCase()) return true;
            if (sym && abbr === sym) return true;
            return false;
        });

        if (!match) return 0;

        const tokenDecimals = Number(match.tokenDecimal ?? match.decimals ?? decimals);
        return Number(match.balance) / 10 ** tokenDecimals;
    });
}

async function fetchTonNative(address, decimals = 9) {
    const response = await axios.get(
        `https://toncenter.com/api/v2/getAddressBalance?address=${address}`,
        { timeout: 15000 },
    );

    const balance = response.data?.result;
    if (balance == null) {
        throw new Error('TonCenter native balance request failed');
    }

    return Number(balance) / 10 ** decimals;
}

async function fetchTonJetton(address, jettonAddress, decimals) {
    if (!jettonAddress) throw new Error('Jetton contract address is required');

    const response = await axios.get(
        `https://toncenter.com/api/v3/jetton/wallets?owner_address=${address}&jetton_address=${jettonAddress}&limit=1&offset=0`,
        { timeout: 15000 },
    );

    const raw = response.data?.jetton_wallets?.[0]?.balance;
    if (raw == null || raw === 0) return 0;

    return Number(raw) / 10 ** decimals;
}

async function fetchSolNative(address, decimals = 9) {
    const response = await axios.post(
        solanaRpcUrl(),
        {
            jsonrpc: '2.0',
            id: 1,
            method: 'getBalance',
            params: [address],
        },
        { timeout: 15000 },
    );

    const lamports = response.data?.result?.value;
    if (lamports == null) {
        throw new Error('Solana RPC balance request failed');
    }

    return lamports / 10 ** decimals;
}

async function fetchSolToken(address, mintAddress, decimals) {
    if (!mintAddress) throw new Error('Token mint address is required for SOL tokens');

    const response = await axios.post(
        solanaRpcUrl(),
        {
            jsonrpc: '2.0',
            id: 1,
            method: 'getTokenAccountsByOwner',
            params: [
                address,
                { mint: mintAddress },
                { encoding: 'jsonParsed' },
            ],
        },
        { timeout: 15000 },
    );

    const accounts = response.data?.result?.value ?? [];
    if (accounts.length === 0) return 0;

    const amount = accounts[0]?.account?.data?.parsed?.info?.tokenAmount?.amount;
    if (!amount) return 0;

    return Number(amount) / 10 ** decimals;
}

async function fetchXrpNative(address, decimals = 6) {
    const response = await axios.post(
        'https://s1.ripple.com:51234/',
        {
            method: 'account_info',
            params: [{ account: address, ledger_index: 'validated' }],
        },
        { timeout: 15000 },
    );

    const drops = response.data?.result?.account_data?.Balance;
    if (drops == null) {
        throw new Error('XRP account_info request failed');
    }

    return Number(drops) / 10 ** decimals;
}

async function fetchSuiNative(address, decimals = 9) {
    const key = suiApiKey();
    const headers = key ? { 'x-api-key': key } : {};

    const response = await axios.get(
        `https://api.blockberry.one/sui/v1/accounts/${address}/balance`,
        { headers, timeout: 15000 },
    );

    const sui = Array.isArray(response.data)
        ? response.data.find((coin) => coin.coinType === '0x2::sui::SUI')
        : null;

    if (!sui?.balance) return 0;

    return Number(sui.balance) / 10 ** decimals;
}

async function fetchSuiToken(address, coinType, decimals) {
    if (!coinType) throw new Error('Coin type is required for SUI tokens');

    const key = suiApiKey();
    const headers = key ? { 'x-api-key': key } : {};

    const response = await axios.get(
        `https://api.blockberry.one/sui/v1/accounts/${address}/balance`,
        { headers, timeout: 15000 },
    );

    const coin = Array.isArray(response.data)
        ? response.data.find((row) => row.coinType === coinType)
        : null;

    if (!coin?.balance) return 0;

    return Number(coin.balance) / 10 ** decimals;
}

/**
 * @param {{ network: string, address: string, asset_type: string, contract_address?: string|null, decimals: number }} monitor
 */
export async function fetchBalance(monitor) {
    const {
        network,
        address,
        asset_type: assetType,
        contract_address: contract,
        decimals,
        symbol,
    } = monitor;

    if (assetType === 'native') {
        switch (network) {
            case 'ETH':
            case 'BNB':
            case 'ARB':
            case 'MATIC':
            case 'OP':
                return fetchEvmNative(network, address, decimals);
            case 'SONIC':
                return fetchSonicNative(address, decimals);
            case 'TRX':
                return fetchTrxNative(address, decimals);
            case 'TON':
                return fetchTonNative(address, decimals);
            case 'SOL':
                return fetchSolNative(address, decimals);
            case 'XRP':
                return fetchXrpNative(address, decimals);
            case 'SUI':
                return fetchSuiNative(address, decimals);
            default:
                throw new Error(`Unsupported network for native balance: ${network}`);
        }
    }

    switch (network) {
        case 'ETH':
        case 'BNB':
        case 'ARB':
        case 'MATIC':
        case 'OP':
            return fetchEvmToken(network, address, contract, decimals);
        case 'TRX':
            return fetchTrxToken(address, contract, decimals, symbol);
        case 'TON':
            return fetchTonJetton(address, contract, decimals);
        case 'SOL':
            return fetchSolToken(address, contract, decimals);
        case 'SUI':
            return fetchSuiToken(address, contract, decimals);
        default:
            throw new Error(`Unsupported network for token balance: ${network}`);
    }
}
