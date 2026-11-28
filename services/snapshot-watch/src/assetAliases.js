/**
 * Canonical asset grouping for Snapshot Watch totals.
 * Contract aliases win when a contract is known; otherwise symbol aliases apply.
 */
import { NETWORK_USDT } from './networks.js';

/** Raw symbol → canonical display asset */
const SYMBOL_ALIASES = {
  USDT: 'USDT',
  USDT0: 'USDT',
  // Etherscan intermittently labels native Arb/etc USDT as USD0
  USD0: 'USDT',
  'BSC-USD': 'USDT',
  'USD₮': 'USDT',
  'USDT.E': 'USDT',
  USDTE: 'USDT',
  'BRIDGED USDT': 'USDT',

  USDC: 'USDC',
  USDC0: 'USDC',
  'USDC.E': 'USDC',
  USDCE: 'USDC',

  ETH: 'ETH',
  WETH: 'ETH',

  BTC: 'BTC',
  // WBTC / BTCB stay as their own assets (do not roll into BTC).
};

/** Known stablecoin contracts → canonical asset */
const CONTRACT_ALIASES = new Map();

for (const cfg of Object.values(NETWORK_USDT)) {
  if (!cfg?.usdtContract) continue;
  CONTRACT_ALIASES.set(String(cfg.usdtContract).toLowerCase(), 'USDT');
}

// Common bridged / renamed USDT contracts (POL USDT0 / LayerZero-style, etc.)
for (const addr of [
  // Polygon official USDT (often labeled USDT0 in explorers)
  '0xc2132d05d31c914a87c6611c10748aeb04b58e8f',
  // Arbitrum USDT (explorer often shows USD₮0)
  '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9',
]) {
  CONTRACT_ALIASES.set(addr.toLowerCase(), 'USDT');
}

// Official native USDC contracts (Circle)
for (const addr of [
  '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48', // ETH
  '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d', // BSC
  '0x3c499c542cef5e3811e1192ce70d8cc03d5c3359', // POL native USDC
  '0x2791bca1f2de4661ed88a30c99a7a9449aa84174', // POL USDC.e
  '0xaf88d065e77c8cc2239327c5edb3a432268e5831', // ARB
  '0x0b2c639c533813f4aa9d7837caf62653d097ff85', // OP
  '0xb97ef9ef8734c71904d8002f8b6bc66dd9c48a6e', // AVAX
  '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', // BASE
]) {
  CONTRACT_ALIASES.set(addr.toLowerCase(), 'USDC');
}

/**
 * uniqueAssetName used to append -<hex6> when spam stole a symbol before the
 * whitelist filter ran (e.g. real OP USDT → USDT-94B008). Only fold those
 * back into the base asset when the hex tag matches a known official contract.
 * Bare fakes like USDT-376877 must NOT inflate USDT totals.
 */
function aliasFromContractTaggedSymbol(raw) {
  const m = String(raw || '')
    .trim()
    .toUpperCase()
    .match(/^([A-Z0-9.]+)-([A-F0-9]{4,8})$/);
  if (!m) return null;
  const base = m[1];
  const tag = m[2].toLowerCase();
  const canonical = SYMBOL_ALIASES[base];
  if (!canonical) return null;
  for (const addr of CONTRACT_ALIASES.keys()) {
    if (addr.replace(/^0x/i, '').startsWith(tag)) return canonical;
  }
  return null;
}

/**
 * @param {{ asset?: string|null, tokenAddress?: string|null }} row
 * @returns {string}
 */
export function canonicalizeAsset(row = {}) {
  const token = String(row.tokenAddress || '').trim().toLowerCase();
  if (token && CONTRACT_ALIASES.has(token)) {
    return CONTRACT_ALIASES.get(token);
  }

  const raw = String(row.asset || '')
    .trim()
    .toUpperCase()
    .replace(/₮/g, 'T') // USD₮0 → USDT0
    .replace(/\s+/g, ' ');
  if (!raw) return 'UNKNOWN';

  if (SYMBOL_ALIASES[raw]) return SYMBOL_ALIASES[raw];
  // After ₮→T, explorer "USD₮0" becomes USDT0
  if (raw === 'USDT0' || raw === 'USD0') return 'USDT';

  const fromTag = aliasFromContractTaggedSymbol(raw);
  if (fromTag) return fromTag;

  // Do not treat USDT-XXXX spam labels as USDT.
  if (/^[A-Z0-9.]+-[A-F0-9]{4,8}$/.test(raw)) return raw;

  const base = raw.split('-')[0];
  if (SYMBOL_ALIASES[base]) return SYMBOL_ALIASES[base];
  return base || raw;
}

/**
 * Reverse lookup: which raw symbols roll into a canonical asset (for UI hints).
 * @param {Iterable<string>} rawSymbols
 * @param {string} canonical
 */
export function rawSymbolsForCanonical(rawSymbols, canonical) {
  const out = new Set();
  for (const raw of rawSymbols) {
    if (canonicalizeAsset({ asset: raw }) === canonical) out.add(String(raw).toUpperCase());
  }
  return [...out].sort();
}
