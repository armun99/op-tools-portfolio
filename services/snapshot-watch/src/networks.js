/**
 * Snapshot Watch balance configs.
 * EVM / TRX / SOL / TON: USDT watch rows (EVM then expands to known ERC-20s).
 * Other Transacteller nets: native coin only.
 */

/** @typedef {'evm-token' | 'tron-token' | 'sol-token' | 'ton-token' | 'cryptoapis-utxo' | 'cardano-native' | 'xrp-native' | 'evm-native' | 'dot-native' | 'fil-native' | 'sui-native' | 'unsupported'} FetchKind */

/**
 * @typedef {{
 *   network: string,
 *   usdtContract: string | null,
 *   decimals: number,
 *   chainId?: number,
 *   kind: 'evm' | 'tron' | 'sol' | 'ton' | 'unsupported'
 * }} NetworkUsdtConfig
 */

/**
 * @typedef {{
 *   network: string,
 *   asset: string,
 *   kind: FetchKind,
 *   decimals: number,
 *   chainId?: number,
 *   contract?: string | null,
 *   cryptoapisChain?: string,
 *   encodeAddress?: boolean,
 * }} BalanceConfig
 */

/** @type {Record<string, NetworkUsdtConfig>} */
export const NETWORK_USDT = {
  ETH: {
    network: 'ETH',
    kind: 'evm',
    chainId: 1,
    usdtContract: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
    decimals: 6,
  },
  BSC: {
    network: 'BSC',
    kind: 'evm',
    chainId: 56,
    usdtContract: '0x55d398326f99059fF775485246999027B3197955',
    decimals: 18,
  },
  BNB: {
    network: 'BNB',
    kind: 'evm',
    chainId: 56,
    usdtContract: '0x55d398326f99059fF775485246999027B3197955',
    decimals: 18,
  },
  POL: {
    network: 'POL',
    kind: 'evm',
    chainId: 137,
    usdtContract: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
    decimals: 6,
  },
  ARB: {
    network: 'ARB',
    kind: 'evm',
    chainId: 42161,
    usdtContract: '0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9',
    decimals: 6,
  },
  OP: {
    network: 'OP',
    kind: 'evm',
    chainId: 10,
    usdtContract: '0x94b008aA00579c1307B0EF2c499aD98a8ce58e58',
    decimals: 6,
  },
  AVAX: {
    network: 'AVAX',
    kind: 'evm',
    chainId: 43114,
    usdtContract: '0x9702230A8Ea53601f5cD2dc00fDBc13d4dF4A8c7',
    decimals: 6,
  },
  BASE: {
    network: 'BASE',
    kind: 'evm',
    chainId: 8453,
    usdtContract: '0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2',
    decimals: 6,
  },
  FTM: {
    network: 'FTM',
    kind: 'evm',
    chainId: 250,
    usdtContract: '0x049d68029688eAbF473097a2fC38ef61633A3C7A',
    decimals: 6,
  },
  TRX: {
    network: 'TRX',
    kind: 'tron',
    usdtContract: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',
    decimals: 6,
  },
  SOL: {
    network: 'SOL',
    kind: 'sol',
    usdtContract: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
    decimals: 6,
  },
  TON: {
    network: 'TON',
    kind: 'ton',
    usdtContract: 'EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs',
    decimals: 6,
  },
  // Listed so Transacteller networks normalize cleanly; native configs below.
  XRP: { network: 'XRP', kind: 'unsupported', usdtContract: null, decimals: 6 },
  BTC: { network: 'BTC', kind: 'unsupported', usdtContract: null, decimals: 8 },
  LTC: { network: 'LTC', kind: 'unsupported', usdtContract: null, decimals: 8 },
  DOGE: { network: 'DOGE', kind: 'unsupported', usdtContract: null, decimals: 8 },
  BCH: { network: 'BCH', kind: 'unsupported', usdtContract: null, decimals: 8 },
  DASH: { network: 'DASH', kind: 'unsupported', usdtContract: null, decimals: 8 },
  ADA: { network: 'ADA', kind: 'unsupported', usdtContract: null, decimals: 6 },
  DOT: { network: 'DOT', kind: 'unsupported', usdtContract: null, decimals: 10 },
  SUI: { network: 'SUI', kind: 'unsupported', usdtContract: null, decimals: 9 },
  FIL: { network: 'FIL', kind: 'unsupported', usdtContract: null, decimals: 18 },
  KCC: { network: 'KCC', kind: 'unsupported', usdtContract: null, decimals: 18 },
  SONIC: { network: 'SONIC', kind: 'unsupported', usdtContract: null, decimals: 18 },
};

/** Same list as Transacteller monitoring networks. */
export const TRANSACTELLER_NETWORKS = Object.keys(NETWORK_USDT);

export const PHASE1_ASSET = 'USDT';

/** Native-only Transacteller chains (asset symbol === network). */
export const NATIVE_BALANCE_CONFIGS = {
  BTC: {
    network: 'BTC',
    asset: 'BTC',
    kind: 'cryptoapis-utxo',
    decimals: 8,
    cryptoapisChain: 'bitcoin',
  },
  LTC: {
    network: 'LTC',
    asset: 'LTC',
    kind: 'cryptoapis-utxo',
    decimals: 8,
    cryptoapisChain: 'litecoin',
  },
  DOGE: {
    network: 'DOGE',
    asset: 'DOGE',
    kind: 'cryptoapis-utxo',
    decimals: 8,
    cryptoapisChain: 'dogecoin',
  },
  BCH: {
    network: 'BCH',
    asset: 'BCH',
    kind: 'cryptoapis-utxo',
    decimals: 8,
    cryptoapisChain: 'bitcoin-cash',
    encodeAddress: true,
  },
  DASH: {
    network: 'DASH',
    asset: 'DASH',
    kind: 'cryptoapis-utxo',
    decimals: 8,
    cryptoapisChain: 'dash',
  },
  ADA: {
    network: 'ADA',
    asset: 'ADA',
    kind: 'cardano-native',
    decimals: 6,
  },
  XRP: {
    network: 'XRP',
    asset: 'XRP',
    kind: 'xrp-native',
    decimals: 6,
  },
  SONIC: {
    network: 'SONIC',
    asset: 'SONIC',
    kind: 'evm-native',
    decimals: 18,
    chainId: 146,
  },
  DOT: {
    network: 'DOT',
    asset: 'DOT',
    kind: 'dot-native',
    decimals: 10,
  },
  FIL: {
    network: 'FIL',
    asset: 'FIL',
    kind: 'fil-native',
    decimals: 18,
  },
  SUI: {
    network: 'SUI',
    asset: 'SUI',
    kind: 'sui-native',
    decimals: 9,
  },
  KCC: {
    network: 'KCC',
    asset: 'KCC',
    kind: 'evm-native',
    decimals: 18,
    chainId: 321,
  },
};

/**
 * Explicit (network, asset) → balance fetch config.
 * @type {Record<string, BalanceConfig>}
 */
export const BALANCE_CONFIGS = {};

for (const [net, cfg] of Object.entries(NETWORK_USDT)) {
  if (cfg.kind === 'unsupported' || !cfg.usdtContract) continue;
  const kindMap = {
    evm: 'evm-token',
    tron: 'tron-token',
    sol: 'sol-token',
    ton: 'ton-token',
  };
  const kind = kindMap[cfg.kind];
  if (!kind) continue;
  BALANCE_CONFIGS[`${net}:USDT`] = {
    network: net,
    asset: 'USDT',
    kind,
    chainId: cfg.chainId,
    contract: cfg.usdtContract,
    decimals: cfg.decimals,
  };
}

for (const [net, cfg] of Object.entries(NATIVE_BALANCE_CONFIGS)) {
  BALANCE_CONFIGS[`${net}:${cfg.asset}`] = { ...cfg };
}

export const SNAPSHOT_ASSETS = [
  ...new Set(Object.values(BALANCE_CONFIGS).map((c) => c.asset)),
].sort();

export function normalizeNetwork(network) {
  const n = String(network || '').trim().toUpperCase();
  if (n === 'MATIC') return 'POL';
  if (n === 'BNB') return 'BSC';
  return n;
}

export function normalizeAsset(asset) {
  return String(asset || PHASE1_ASSET).trim().toUpperCase() || PHASE1_ASSET;
}

/**
 * Default snapshot asset for a Transacteller network row.
 * USDT chains stay on USDT; native-only chains use the coin symbol.
 */
export function defaultAssetForNetwork(network) {
  const net = normalizeNetwork(network);
  if (BALANCE_CONFIGS[`${net}:USDT`]) return 'USDT';
  const native = NATIVE_BALANCE_CONFIGS[net];
  return native?.asset || null;
}

export function getNetworkConfig(network) {
  const n = normalizeNetwork(network);
  return NETWORK_USDT[n] || null;
}

/**
 * @param {string} network
 * @param {string} [asset]
 * @returns {BalanceConfig | null}
 */
export function getBalanceConfig(network, asset) {
  const net = normalizeNetwork(network);
  const sym = normalizeAsset(asset);
  return BALANCE_CONFIGS[`${net}:${sym}`] || null;
}

export function isSupportedPair(network, asset) {
  return Boolean(getBalanceConfig(network, asset));
}

export function isEvmHoldingsKind(kind) {
  return kind === 'evm-token';
}

export function isNativeFetchKind(kind) {
  return [
    'cryptoapis-utxo',
    'cardano-native',
    'xrp-native',
    'evm-native',
    'dot-native',
    'fil-native',
    'sui-native',
  ].includes(kind);
}

/** Networks allowed for a given asset (for UI dropdowns). */
export function networksForAsset(asset) {
  const sym = normalizeAsset(asset);
  const nets = [];
  for (const key of Object.keys(BALANCE_CONFIGS)) {
    const [net, a] = key.split(':');
    if (a === sym && !nets.includes(net)) nets.push(net);
  }
  return nets.sort();
}

export function assetsForNetwork(network) {
  const net = normalizeNetwork(network);
  const assets = [];
  for (const key of Object.keys(BALANCE_CONFIGS)) {
    const [n, a] = key.split(':');
    if (n === net && !assets.includes(a)) assets.push(a);
  }
  return assets;
}

export function supportedPairsMeta() {
  return SNAPSHOT_ASSETS.map((asset) => ({
    asset,
    networks: networksForAsset(asset),
  }));
}
