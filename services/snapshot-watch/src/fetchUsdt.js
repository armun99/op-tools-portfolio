import {
  penalizeEtherscanQueue,
  queuedFetch,
} from '@op-tools/etherscan-queue';
import { knownContractsFor } from './knownContracts.js';
import { NETWORK_USDT } from './networks.js';

const ETHERSCAN_V2 = 'https://api.etherscan.io/v2/api';
/**
 * In-process Etherscan pacing for this worker. Cross-app spacing lives in
 * @op-tools/etherscan-queue (ETHERSCAN_MIN_GAP_MS, default 200ms ≈ 5/sec).
 */
const EVM_GAP_MS = Math.max(
  500,
  parseInt(process.env.SNAPSHOT_WATCH_EVM_GAP_MS || '1000', 10) || 1000,
);
/** TronGrid spacing (ms). */
const TRON_GAP_MS = Math.max(
  200,
  parseInt(process.env.SNAPSHOT_WATCH_TRON_GAP_MS || '500', 10) || 500,
);
const TON_GAP_MS = Math.max(
  200,
  parseInt(process.env.SNAPSHOT_WATCH_TON_GAP_MS || '800', 10) || 800,
);
const TRONGRID_BASE = (
  process.env.SNAPSHOT_WATCH_TRONGRID_BASE_URL ||
  process.env.TRONGRID_BASE_URL ||
  'https://api.trongrid.io'
).replace(/\/$/, '');
const TONCENTER_BASE = (
  process.env.SNAPSHOT_WATCH_TONCENTER_BASE_URL ||
  'https://toncenter.com'
).replace(/\/$/, '');

let lastEvm = 0;
let lastTron = 0;
let lastTon = 0;
/** @type {Promise<void>} */
let evmQ = Promise.resolve();
/** @type {Promise<void>} */
let tronQ = Promise.resolve();
/** @type {Promise<void>} */
let tonQ = Promise.resolve();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Random delay in [minMs, maxMs] — spreads retries so they don't align. */
export function randomRetryDelayMs(minMs = 5000, maxMs = 15000) {
  const lo = Math.max(
    0,
    parseInt(process.env.SNAPSHOT_WATCH_RETRY_MIN_MS || String(minMs), 10) || minMs,
  );
  const hi = Math.max(
    lo,
    parseInt(process.env.SNAPSHOT_WATCH_RETRY_MAX_MS || String(maxMs), 10) || maxMs,
  );
  return lo + Math.floor(Math.random() * (hi - lo + 1));
}

function isRateLimitMessage(msg) {
  const s = String(msg || '').trim();
  // Pure digit strings are token balances (can contain "429" as digits) — never rate-limit text
  if (!s || /^\d+$/.test(s)) return false;
  return /rate.?limit|max calls|too many requests|\b429\b/i.test(s);
}

/**
 * Push the EVM queue cool-down forward so the next chain call waits.
 * @param {number} extraMs
 */
export function bumpEvmCooldown(extraMs) {
  lastEvm = Math.max(lastEvm, Date.now() + Math.max(0, extraMs));
}

export function bumpTronCooldown(extraMs) {
  lastTron = Math.max(lastTron, Date.now() + Math.max(0, extraMs));
}

export function bumpTonCooldown(extraMs) {
  lastTon = Math.max(lastTon, Date.now() + Math.max(0, extraMs));
}

export function enqueueEvm(task) {
  const run = evmQ.then(async () => {
    const wait = Math.max(0, EVM_GAP_MS - (Date.now() - lastEvm));
    if (wait) await sleep(wait);
    try {
      return await task();
    } catch (err) {
      if (isRateLimitMessage(err?.message || err)) {
        // Brief cool-down — long pauses burn the hourly report SLA
        const cool = randomRetryDelayMs(
          parseInt(process.env.SNAPSHOT_WATCH_EVM_COOLDOWN_MIN_MS || '1000', 10) || 1000,
          parseInt(process.env.SNAPSHOT_WATCH_EVM_COOLDOWN_MAX_MS || '3000', 10) || 3000,
        );
        lastEvm = Date.now() + cool;
        void penalizeEtherscanQueue(cool);
      }
      throw err;
    } finally {
      lastEvm = Math.max(lastEvm, Date.now());
    }
  });
  evmQ = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function enqueueTron(task) {
  const run = tronQ.then(async () => {
    const wait = Math.max(0, TRON_GAP_MS - (Date.now() - lastTron));
    if (wait) await sleep(wait);
    try {
      return await task();
    } catch (err) {
      if (isRateLimitMessage(err?.message || err)) {
        const cool = randomRetryDelayMs(5000, 15000);
        lastTron = Date.now() + cool;
      }
      throw err;
    } finally {
      lastTron = Math.max(lastTron, Date.now());
    }
  });
  tronQ = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function enqueueTon(task) {
  const run = tonQ.then(async () => {
    const wait = Math.max(0, TON_GAP_MS - (Date.now() - lastTon));
    if (wait) await sleep(wait);
    try {
      return await task();
    } catch (err) {
      if (isRateLimitMessage(err?.message || err)) {
        const cool = randomRetryDelayMs(5000, 15000);
        lastTon = Date.now() + cool;
      }
      throw err;
    } finally {
      lastTon = Math.max(lastTon, Date.now());
    }
  });
  tonQ = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function etherscanKey() {
  // Prefer a snapshot-only key so Transacteller/BalanceGuard traffic doesn't steal QPS
  return (
    process.env.SNAPSHOT_WATCH_ETHERSCAN_KEY?.trim() ||
    process.env.ETH_SCAN_API_KEY?.trim() ||
    process.env.ETHERSCAN_KEY?.trim() ||
    ''
  );
}

function tronGridApiKey() {
  return (
    process.env.SNAPSHOT_WATCH_TRONGRID_API_KEY?.trim() ||
    process.env.TRONGRID_API_KEY?.trim() ||
    ''
  );
}

function tronGridHeaders() {
  const key = tronGridApiKey();
  return {
    Accept: 'application/json',
    ...(key ? { 'TRON-PRO-API-KEY': key } : {}),
  };
}

/**
 * @param {{ kind: string, chainId?: number, usdtContract: string | null, decimals: number, network: string }} cfg
 * @param {string} address
 * @returns {Promise<{ balance: number | null, raw: string | null, status: string, error?: string }>}
 */
export async function fetchUsdtBalance(cfg, address) {
  if (!cfg || cfg.kind === 'unsupported' || !cfg.usdtContract) {
    return {
      balance: null,
      raw: null,
      status: 'unsupported',
      error: `USDT fetch not implemented for ${cfg?.network || 'network'} yet`,
    };
  }

  try {
    if (cfg.kind === 'evm') {
      return await enqueueEvm(() => fetchEvmUsdt(cfg, address));
    }
    if (cfg.kind === 'tron') {
      return await enqueueTron(() => fetchTronUsdt(cfg, address));
    }
    if (cfg.kind === 'ton') {
      return await enqueueTon(() => fetchTonUsdt(cfg, address));
    }
    if (cfg.kind === 'sol') {
      return await fetchSolUsdt(cfg, address);
    }
    return {
      balance: null,
      raw: null,
      status: 'unsupported',
      error: `Unknown kind ${cfg.kind}`,
    };
  } catch (err) {
    return {
      balance: null,
      raw: null,
      status: 'error',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function fetchEvmUsdt(cfg, address) {
  const key = etherscanKey();
  if (!key) {
    throw new Error('ETH_SCAN_API_KEY (Etherscan) is required for EVM USDT balances');
  }
  const addr = String(address || '').trim();
  const contract = String(cfg.usdtContract || '').trim();
  if (!/^0x[a-fA-F0-9]{40}$/.test(addr)) {
    throw new Error(
      `Invalid EVM address format (got ${addr ? addr.slice(0, 12) + '…' : '(empty)'} len=${addr.length})`,
    );
  }
  if (!/^0x[a-fA-F0-9]{40}$/.test(contract)) {
    throw new Error(`Invalid USDT contract for ${cfg.network}: ${contract.slice(0, 18)}…`);
  }
  const url = new URL(ETHERSCAN_V2);
  url.searchParams.set('chainid', String(cfg.chainId));
  url.searchParams.set('module', 'account');
  url.searchParams.set('action', 'tokenbalance');
  url.searchParams.set('contractaddress', contract);
  url.searchParams.set('address', addr);
  url.searchParams.set('tag', 'latest');
  url.searchParams.set('apikey', key);

  const res = await queuedFetch(
    url,
    { signal: AbortSignal.timeout(20000) },
    { owner: 'snapshot', priority: 'high' },
  );
  const json = await res.json();
  const rawCandidate = json.result != null ? String(json.result).trim() : '';
  // Numeric result = balance. Check this BEFORE rate-limit heuristics (balances can embed "429").
  if (/^\d+$/.test(rawCandidate)) {
    const raw = rawCandidate;
    const base = 10n ** BigInt(cfg.decimals);
    const whole = BigInt(raw) / base;
    const frac = BigInt(raw) % base;
    const balance = Number(whole) + Number(frac) / Number(base);
    if (!Number.isFinite(balance)) throw new Error(`Invalid balance: ${raw}`);
    return { balance, raw, status: 'ok' };
  }
  const msg = `${json.message || ''} ${rawCandidate}`;
  if (res.status === 429 || isRateLimitMessage(msg) || isRateLimitMessage(json.message)) {
    throw new Error(rawCandidate || json.message || 'Etherscan rate limit');
  }
  if (String(json.status) !== '1' && json.result == null) {
    throw new Error(json.message || json.result || 'Etherscan tokenbalance failed');
  }
  throw new Error(rawCandidate || json.message || 'Etherscan tokenbalance failed');
}

/**
 * One Pro call returns every ERC-20 for that address on that chain.
 * Keep offset high enough that whales fit in a single page (docs example uses 100).
 */
const HOLDINGS_OFFSET = Math.min(
  10000,
  Math.max(100, parseInt(process.env.SNAPSHOT_WATCH_HOLDINGS_OFFSET || '1000', 10) || 1000),
);

/**
 * Pro endpoint: all ERC-20 / BEP-20 holdings for one address on one chain.
 * Exactly one Etherscan request per address/network (no pagination loop).
 * https://docs.etherscan.io/api-reference/endpoint/addresstokenbalance
 *
 * @param {{ chainId?: number, network?: string }} cfg
 * @param {string} address
 * @returns {Promise<{
 *   status: string,
 *   holdings: Array<{ asset: string, tokenAddress: string, balance: number, raw: string }>,
 *   error?: string,
 * }>}
 */
export async function fetchEvmTokenHoldings(cfg, address) {
  const key = etherscanKey();
  if (!key) {
    return {
      status: 'error',
      holdings: [],
      error: 'ETH_SCAN_API_KEY (Etherscan) is required for EVM token holdings',
    };
  }
  const addr = String(address || '').trim();
  if (!/^0x[a-fA-F0-9]{40}$/.test(addr)) {
    return {
      status: 'error',
      holdings: [],
      error: `Invalid EVM address format (got ${addr ? addr.slice(0, 12) + '…' : '(empty)'})`,
    };
  }
  const chainId = cfg?.chainId;
  if (!chainId) {
    return {
      status: 'unsupported',
      holdings: [],
      error: `No chainId for ${cfg?.network || 'network'}`,
    };
  }

  try {
    const rawItems = await enqueueEvm(() =>
      fetchEvmHoldingsOnce({ chainId, addr, key, offset: HOLDINGS_OFFSET }),
    );
    if (rawItems.length >= HOLDINGS_OFFSET) {
      console.warn(
        `[snapshot-watch] ${cfg.network || chainId} ${addr.slice(0, 10)}… returned ${rawItems.length} tokens (offset cap ${HOLDINGS_OFFSET}) — raise SNAPSHOT_WATCH_HOLDINGS_OFFSET if incomplete`,
      );
    }
    return {
      status: 'ok',
      holdings: selectHoldings(normalizeHoldings(rawItems), cfg),
    };
  } catch (err) {
    return {
      status: 'error',
      holdings: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function fetchEvmHoldingsOnce({ chainId, addr, key, offset }) {
  const url = new URL(ETHERSCAN_V2);
  url.searchParams.set('chainid', String(chainId));
  url.searchParams.set('module', 'account');
  url.searchParams.set('action', 'addresstokenbalance');
  url.searchParams.set('address', addr);
  url.searchParams.set('page', '1');
  url.searchParams.set('offset', String(offset));
  url.searchParams.set('apikey', key);

  const res = await queuedFetch(
    url,
    { signal: AbortSignal.timeout(25000) },
    { owner: 'snapshot', priority: 'high' },
  );
  const json = await res.json();
  const result = json.result;

  if (Array.isArray(result)) return result;

  const resultText = typeof result === 'string' ? result.trim() : '';
  const msg = `${json.message || ''} ${resultText}`.trim();
  if (res.status === 429 || isRateLimitMessage(msg) || isRateLimitMessage(json.message)) {
    throw new Error(resultText || json.message || 'Etherscan rate limit');
  }
  if (String(json.status) === '0') {
    const m = String(json.message || resultText || '');
    if (/no (transactions|record|records|data|token)/i.test(m)) return [];
    throw new Error(m || 'Etherscan addresstokenbalance failed');
  }
  throw new Error(msg || 'Etherscan addresstokenbalance failed');
}

function normalizeHoldings(items) {
  /** @type {Array<{ symbol: string, tokenAddress: string, balance: number, raw: string, usdValue: number }>} */
  const holdings = [];
  for (const item of items || []) {
    const raw = String(item?.TokenQuantity ?? '').trim();
    if (!/^\d+$/.test(raw) || raw === '0') continue;
    const decimals = Math.max(0, parseInt(String(item?.TokenDivisor ?? '0'), 10) || 0);
    let balance;
    try {
      const base = 10n ** BigInt(decimals);
      const whole = BigInt(raw) / base;
      const frac = BigInt(raw) % base;
      balance = Number(whole) + Number(frac) / Number(base);
    } catch {
      continue;
    }
    if (!Number.isFinite(balance) || balance <= 0) continue;
    const tokenAddress = String(item?.TokenAddress || '').trim();
    const symbol = String(item?.TokenSymbol || '').trim();
    const price = Number(item?.TokenPriceUSD);
    const usdValue = Number.isFinite(price) ? price * balance : 0;
    holdings.push({ symbol, tokenAddress, balance, raw, usdValue });
  }
  return holdings;
}

/**
 * Filter to Transacteller-known contracts first, then name assets.
 * Naming before the filter lets spam "USDT" steal the bare symbol and forces
 * the real OP USDT (0x94b008…) into the misleading label USDT-94B008.
 */
/** Per-network official USDC (Circle) when present on the whitelist. */
const OFFICIAL_USDC = {
  ETH: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
  BSC: '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d',
  BNB: '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d',
  POL: '0x3c499c542cef5e3811e1192ce70d8cc03d5c3359',
  ARB: '0xaf88d065e77c8cc2239327c5edb3a432268e5831',
  OP: '0x0b2c639c533813f4aa9d7837caf62653d097ff85',
  AVAX: '0xb97ef9ef8734c71904d8002f8b6bc66dd9c48a6e',
  BASE: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
};

function selectHoldings(holdings, cfg) {
  const net = String(cfg?.network || '').toUpperCase();
  const allowed = knownContractsFor(net);
  const officialUsdt = String(NETWORK_USDT[net]?.usdtContract || '').toLowerCase();
  const officialUsdc = String(OFFICIAL_USDC[net] || '').toLowerCase();
  const filtered = holdings.filter((h) =>
    allowed.has(String(h.tokenAddress || '').toLowerCase()),
  );

  // Official stables first so they keep bare USDT/USDC labels.
  filtered.sort((a, b) => {
    const rank = (h) => {
      const addr = String(h.tokenAddress || '').toLowerCase();
      if (officialUsdt && addr === officialUsdt) return 0;
      if (officialUsdc && addr === officialUsdc) return 1;
      return 2;
    };
    return rank(a) - rank(b);
  });

  const used = new Set();
  let kept = filtered.map((h) => {
    const addr = String(h.tokenAddress || '').toLowerCase();
    let preferred;
    if (officialUsdt && addr === officialUsdt) preferred = 'USDT';
    else if (officialUsdc && addr === officialUsdc) preferred = 'USDC';
    else preferred = preferredSymbolForContract(addr, h.symbol);
    return {
      asset: uniqueAssetName(preferred, h.tokenAddress, used),
      tokenAddress: h.tokenAddress,
      balance: h.balance,
      raw: h.raw,
      usdValue: h.usdValue,
    };
  });
  kept = forceOfficialStableLabels(kept, officialUsdt, officialUsdc);
  kept.sort((a, b) => a.asset.localeCompare(b.asset));
  return kept;
}

/** Prefer clean symbols for well-known stablecoin contracts. */
function preferredSymbolForContract(tokenAddress, explorerSymbol) {
  const addr = String(tokenAddress || '').toLowerCase();
  for (const cfg of Object.values(NETWORK_USDT)) {
    if (cfg?.usdtContract && String(cfg.usdtContract).toLowerCase() === addr) {
      return 'USDT';
    }
  }
  for (const usdc of Object.values(OFFICIAL_USDC)) {
    if (usdc && addr === usdc) return 'USDC';
  }
  return normalizeTokenSymbol(explorerSymbol) || explorerSymbol;
}

/**
 * Final pass: never persist explorer mislabels for official stables.
 * @param {Array<{ asset: string, tokenAddress: string, balance: number, raw: string, usdValue: number }>} holdings
 */
function forceOfficialStableLabels(holdings, officialUsdt, officialUsdc) {
  return holdings.map((h) => {
    const addr = String(h.tokenAddress || '').toLowerCase();
    if (officialUsdt && addr === officialUsdt && h.asset !== 'USDT') {
      return { ...h, asset: 'USDT' };
    }
    if (officialUsdc && addr === officialUsdc && h.asset !== 'USDC') {
      return { ...h, asset: 'USDC' };
    }
    // Catch any leftover USD₮0 → USD0 style labels
    const norm = normalizeTokenSymbol(h.asset);
    if (norm && norm !== h.asset && (norm === 'USDT' || norm === 'USDC')) {
      return { ...h, asset: norm };
    }
    return h;
  });
}

/**
 * Etherscan labels native Arb USDT as "USD₮0". If we strip ₮ first we get the
 * misleading "USD0" and diffs look like the balance vanished.
 */
export function normalizeTokenSymbol(symbol) {
  let cleaned = String(symbol || '')
    .trim()
    .toUpperCase()
    .replace(/₮/g, 'T') // USD₮0 → USDT0
    .replace(/[^A-Z0-9._-]/g, '')
    .slice(0, 20);
  if (
    cleaned === 'USDT0' ||
    cleaned === 'USD0' ||
    cleaned === 'BSC-USD' ||
    cleaned === 'BSCUSD' ||
    cleaned === 'USDTE'
  ) {
    cleaned = 'USDT';
  }
  if (cleaned === 'USDC0' || cleaned === 'USDCE') cleaned = 'USDC';
  return cleaned;
}

function uniqueAssetName(symbol, tokenAddress, used) {
  const cleaned = normalizeTokenSymbol(symbol);
  const base = cleaned || (tokenAddress ? `T${tokenAddress.slice(2, 8).toUpperCase()}` : 'TOKEN');
  let name = base;
  if (used.has(name)) {
    const tag = String(tokenAddress || '')
      .replace(/^0x/i, '')
      .slice(0, 6)
      .toUpperCase();
    name = `${base.slice(0, 16)}${tag ? `-${tag}` : ''}`.slice(0, 32);
  }
  let i = 2;
  while (used.has(name)) {
    name = `${base.slice(0, 20)}-${i}`.slice(0, 32);
    i += 1;
  }
  used.add(name);
  return name;
}

/**
 * TRX USDT via TronGrid account endpoint (snapshot-watch only — not TronScan).
 */
async function fetchTronUsdt(cfg, address) {
  if (!tronGridApiKey()) {
    throw new Error(
      'SNAPSHOT_WATCH_TRONGRID_API_KEY is required for TRX USDT (TronGrid)',
    );
  }

  const addr = String(address || '').trim();
  if (!addr || addr.startsWith('enc:')) {
    throw new Error(`Invalid TRX address for TronGrid: ${addr ? addr.slice(0, 12) + '…' : '(empty)'}`);
  }
  if (!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(addr)) {
    throw new Error(`A valid account address is required (got ${addr.slice(0, 8)}… len=${addr.length})`);
  }

  const url = `${TRONGRID_BASE}/v1/accounts/${encodeURIComponent(addr)}`;
  const res = await fetch(url, {
    headers: tronGridHeaders(),
    signal: AbortSignal.timeout(25000),
  });
  const text = await res.text();
  let json = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    /* ignore */
  }
  const bodyMsg = typeof json === 'object' ? JSON.stringify(json) : String(text || '');
  if (res.status === 429 || isRateLimitMessage(bodyMsg)) {
    throw new Error('TronGrid rate limit');
  }
  // TronGrid sometimes 404s for never-activated accounts — treat as zero.
  if (res.status === 404) {
    return { balance: 0, raw: '0', status: 'ok' };
  }
  if (!res.ok) {
    throw new Error(
      json.Error || json.error || json.message || `TronGrid HTTP ${res.status}`,
    );
  }

  const account = Array.isArray(json.data) ? json.data[0] : json.data;
  if (!account) {
    return { balance: 0, raw: '0', status: 'ok' };
  }

  const contract = String(cfg.usdtContract || '').trim();
  /** @type {Record<string, string>} */
  const balances = {};
  for (const row of account.trc20 || []) {
    if (row && typeof row === 'object') Object.assign(balances, row);
  }

  const raw = balances[contract];
  if (raw == null || raw === '') {
    return { balance: 0, raw: '0', status: 'ok' };
  }

  const balance = Number(raw) / 10 ** cfg.decimals;
  return {
    balance: Number.isFinite(balance) ? balance : 0,
    raw: String(raw),
    status: 'ok',
  };
}

/**
 * TON USDT jetton via TonCenter v3 — same as BalanceGuard fetchTonJetton.
 * Accepts raw `0:…` or user-friendly `EQ…` / `UQ…` owner addresses.
 */
async function fetchTonUsdt(cfg, address) {
  const owner = String(address || '').trim();
  if (!owner || owner.startsWith('enc:')) {
    throw new Error(`Invalid TON address: ${owner ? owner.slice(0, 16) + '…' : '(empty)'}`);
  }

  const url = new URL(`${TONCENTER_BASE}/api/v3/jetton/wallets`);
  url.searchParams.set('owner_address', owner);
  url.searchParams.set('jetton_address', cfg.usdtContract);
  url.searchParams.set('limit', '1');
  url.searchParams.set('offset', '0');

  const headers = { Accept: 'application/json' };
  const apiKey =
    process.env.SNAPSHOT_WATCH_TONCENTER_API_KEY?.trim() ||
    process.env.TONCENTER_API_KEY?.trim() ||
    '';
  if (apiKey) headers['X-API-Key'] = apiKey;

  const res = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(25000),
  });
  const text = await res.text();
  let json = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    /* ignore */
  }
  if (res.status === 429 || isRateLimitMessage(text)) {
    throw new Error('TonCenter rate limit');
  }
  if (!res.ok) {
    throw new Error(json.error || json.message || `TonCenter HTTP ${res.status}`);
  }

  const raw = json.jetton_wallets?.[0]?.balance;
  if (raw == null || raw === '' || raw === 0) {
    return { balance: 0, raw: '0', status: 'ok' };
  }

  const balance = Number(raw) / 10 ** cfg.decimals;
  return {
    balance: Number.isFinite(balance) ? balance : 0,
    raw: String(raw),
    status: 'ok',
  };
}

async function fetchSolUsdt(cfg, address) {
  const rpc =
    process.env.SOLANA_RPC_URL?.trim() ||
    process.env.SNAPSHOT_WATCH_SOLANA_RPC?.trim() ||
    'https://api.mainnet-beta.solana.com';

  const body = {
    jsonrpc: '2.0',
    id: 1,
    method: 'getTokenAccountsByOwner',
    params: [
      address,
      { mint: cfg.usdtContract },
      { encoding: 'jsonParsed' },
    ],
  };

  const res = await fetch(rpc, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25000),
  });
  const json = await res.json();
  if (json.error) throw new Error(json.error.message || 'Solana RPC error');

  const accounts = json.result?.value || [];
  if (!accounts.length) {
    return { balance: 0, raw: '0', status: 'ok' };
  }

  let total = 0;
  let rawSum = 0n;
  for (const acc of accounts) {
    const info = acc.account?.data?.parsed?.info?.tokenAmount;
    if (!info) continue;
    const ui = Number(info.uiAmountString ?? info.uiAmount ?? 0);
    if (Number.isFinite(ui)) total += ui;
    try {
      rawSum += BigInt(info.amount || '0');
    } catch {
      /* ignore */
    }
  }
  return { balance: total, raw: String(rawSum), status: 'ok' };
}
