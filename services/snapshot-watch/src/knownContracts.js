/**
 * Known token contracts from Transacteller per-network whitelist files.
 * Snapshot keeps only these ERC-20s so fake/spam tokens never land in a run.
 *
 * Docker ships a bundled JSON (src/data/known-contracts.json). Locally we also
 * overlay the live Transacteller files when they exist.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NETWORK_USDT, normalizeNetwork } from './networks.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BUNDLE_PATH = path.join(__dirname, 'data', 'known-contracts.json');
const CHAIN_DIR = path.resolve(
  __dirname,
  '../../transacteller/src/services/blockchain',
);

/** Transacteller checker files that own the real-token whitelist. */
export const SOURCE_FILES = {
  ETH: ['checkEthHW.js', 'ethterminalwallet.js', 'ethcollectwallets.js'],
  BSC: ['checkBscToken.js', 'bnbcollectwallets.js'],
  POL: ['maticCheck.js'],
  ARB: ['arbCheck.js'],
  OP: ['OPCheck.js'],
  AVAX: ['avaxtokens.js'],
};

/** @type {Record<string, Set<string>>} */
const CONTRACTS = {};

function extractWhitelist(source) {
  const start = source.search(/whitelistedContracts\s*=\s*\[/);
  if (start < 0) return [];
  const from = source.indexOf('[', start);
  let depth = 0;
  let end = -1;
  for (let i = from; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === '[') depth += 1;
    else if (ch === ']') {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end < 0) return [];
  const block = source.slice(from, end + 1);
  return (block.match(/0x[a-fA-F0-9]{40}/g) || []).map((a) => a.toLowerCase());
}

function addUsdtFallbacks(map) {
  for (const [net, cfg] of Object.entries(NETWORK_USDT)) {
    const canon = normalizeNetwork(net);
    if (cfg.kind !== 'evm') continue;
    if (!map[canon]) map[canon] = new Set();
    if (cfg.usdtContract) map[canon].add(String(cfg.usdtContract).toLowerCase());
  }
}

/**
 * Parse Transacteller whitelist files when they exist on disk.
 * @returns {Record<string, Set<string>>}
 */
export function collectContractsFromSources() {
  /** @type {Record<string, Set<string>>} */
  const map = {};
  for (const [network, files] of Object.entries(SOURCE_FILES)) {
    const set = map[network] || new Set();
    for (const file of files) {
      const full = path.join(CHAIN_DIR, file);
      if (!fs.existsSync(full)) continue;
      const source = fs.readFileSync(full, 'utf8');
      for (const addr of extractWhitelist(source)) set.add(addr);
    }
    map[network] = set;
  }
  addUsdtFallbacks(map);
  return map;
}

function loadBundle() {
  if (!fs.existsSync(BUNDLE_PATH)) return;
  const raw = JSON.parse(fs.readFileSync(BUNDLE_PATH, 'utf8'));
  for (const [net, addrs] of Object.entries(raw || {})) {
    const canon = normalizeNetwork(net);
    if (!CONTRACTS[canon]) CONTRACTS[canon] = new Set();
    for (const addr of addrs || []) {
      if (addr) CONTRACTS[canon].add(String(addr).toLowerCase());
    }
  }
}

function overlaySources() {
  if (!fs.existsSync(CHAIN_DIR)) return;
  const live = collectContractsFromSources();
  for (const [net, set] of Object.entries(live)) {
    if (!CONTRACTS[net]) CONTRACTS[net] = new Set();
    for (const addr of set) CONTRACTS[net].add(addr);
  }
}

function loadContracts() {
  loadBundle();
  overlaySources();
  addUsdtFallbacks(CONTRACTS);

  const summary = Object.entries(CONTRACTS)
    .map(([net, set]) => `${net} ${set.size}`)
    .join(', ');
  const source = fs.existsSync(CHAIN_DIR) ? 'transacteller files + bundle' : 'bundled JSON';
  console.log(`[snapshot-watch] known token contracts (${source}): ${summary}`);
}

loadContracts();

/**
 * @param {string} [network]
 * @returns {Set<string>} lowercase 0x contracts for this chain
 */
export function knownContractsFor(network) {
  const net = normalizeNetwork(network);
  if (CONTRACTS[net]) return CONTRACTS[net];
  const set = new Set();
  const usdt = NETWORK_USDT[net]?.usdtContract;
  if (usdt) set.add(String(usdt).toLowerCase());
  return set;
}
