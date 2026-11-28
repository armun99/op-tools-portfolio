/**
 * Native-coin balance fetchers for non-USDT Snapshot Watch networks.
 */
import { queuedFetch } from '@op-tools/etherscan-queue';

const CRYPTOAPIS_BASE = 'https://rest.cryptoapis.io';
const ETHERSCAN_V2 = 'https://api.etherscan.io/v2/api';

const CRYPTOAPIS_UTXO = {
  BTC: 'bitcoin',
  LTC: 'litecoin',
  DOGE: 'dogecoin',
  BCH: 'bitcoin-cash',
  DASH: 'dash',
};

function cryptoApisKey() {
  return (
    process.env.BTC_API_KEY?.trim() ||
    process.env.CRYPTOAPIS_API_KEY?.trim() ||
    ''
  );
}

function etherscanKey() {
  return (
    process.env.SNAPSHOT_WATCH_ETHERSCAN_KEY?.trim() ||
    process.env.ETH_SCAN_API_KEY?.trim() ||
    process.env.ETHERSCAN_KEY?.trim() ||
    process.env.SONIC_API_KEY?.trim() ||
    ''
  );
}

function ok(balance, raw) {
  return { balance, raw: raw != null ? String(raw) : null, status: 'ok' };
}

function fail(error, status = 'error') {
  return { balance: null, raw: null, status, error };
}

/**
 * @param {import('./networks.js').BalanceConfig} cfg
 * @param {string} address
 */
export async function fetchNativeBalance(cfg, address) {
  const addr = String(address || '').trim();
  if (!addr) return fail('address is required');

  try {
    switch (cfg?.kind) {
      case 'cryptoapis-utxo':
        return await fetchCryptoApisUtxo(cfg.cryptoapisChain || CRYPTOAPIS_UTXO[cfg.network], addr, {
          encodeAddress: Boolean(cfg.encodeAddress),
        });
      case 'cardano-native':
        return await fetchCardanoNative(addr);
      case 'xrp-native':
        return await fetchXrpNative(addr, cfg.decimals ?? 6);
      case 'evm-native':
        return await fetchEvmNative(cfg.chainId, addr, cfg.decimals ?? 18);
      case 'dot-native':
        return await fetchDotNative(addr, cfg.decimals ?? 10);
      case 'fil-native':
        return await fetchFilNative(addr);
      case 'sui-native':
        return await fetchSuiNative(addr, cfg.decimals ?? 9);
      default:
        return fail(`Unsupported native kind ${cfg?.kind}`, 'unsupported');
    }
  } catch (err) {
    return fail(err instanceof Error ? err.message : String(err));
  }
}

async function fetchCryptoApisUtxo(blockchain, address, { encodeAddress = false } = {}) {
  const key = cryptoApisKey();
  if (!key) return fail('BTC_API_KEY / CRYPTOAPIS_API_KEY is required');
  if (!blockchain) return fail('CryptoAPIs blockchain name missing', 'unsupported');

  const pathAddress = encodeAddress ? encodeURIComponent(address) : address;
  const url = `${CRYPTOAPIS_BASE}/addresses-latest/utxo/${blockchain}/mainnet/${pathAddress}/balance`;
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': key,
    },
    signal: AbortSignal.timeout(25000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = json?.error?.message || json?.message || `CryptoAPIs HTTP ${res.status}`;
    if (res.status === 429) throw new Error(`CryptoAPIs rate limit: ${msg}`);
    throw new Error(msg);
  }
  const amount = json?.data?.item?.confirmedBalance?.amount;
  if (amount == null) throw new Error('CryptoAPIs balance missing confirmedBalance');
  const balance = Number(amount);
  if (!Number.isFinite(balance)) throw new Error(`Invalid CryptoAPIs balance: ${amount}`);
  return ok(balance, amount);
}

async function fetchCardanoNative(address) {
  // Same default as Transacteller cardano.js when CARDANO_API_KEY is unset.
  const key =
    process.env.CARDANO_API_KEY?.trim() ||
    '';
  const hex = toCardanoHex(address);
  const url = `https://api.cardanoscan.io/api/v1/address/balance?address=${encodeURIComponent(hex)}`;
  const res = await fetch(url, {
    headers: {
      apiKey: key,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(25000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error || json?.message || `Cardanoscan HTTP ${res.status}`);
  }
  const lovelace = json?.balance;
  if (lovelace == null) throw new Error('Cardanoscan balance missing');
  const balance = Number(lovelace) / 1e6;
  if (!Number.isFinite(balance)) throw new Error(`Invalid ADA balance: ${lovelace}`);
  return ok(balance, String(lovelace));
}

function toCardanoHex(address) {
  const trimmed = String(address || '').trim();
  if (/^[0-9a-f]+$/i.test(trimmed)) return trimmed.toLowerCase();
  // Bech32 addr1… — Cardanoscan accepts hex; leave bech32 if already hex fails upstream.
  return trimmed;
}

async function fetchXrpNative(address, decimals = 6) {
  const res = await fetch('https://s1.ripple.com:51234/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      method: 'account_info',
      params: [{ account: address, ledger_index: 'validated' }],
    }),
    signal: AbortSignal.timeout(20000),
  });
  const json = await res.json().catch(() => ({}));
  const drops = json?.result?.account_data?.Balance;
  if (drops == null) {
    const code = json?.result?.error || json?.error || 'account_info failed';
    if (String(code).includes('actNotFound')) return ok(0, '0');
    throw new Error(String(code));
  }
  const balance = Number(drops) / 10 ** decimals;
  if (!Number.isFinite(balance)) throw new Error(`Invalid XRP balance: ${drops}`);
  return ok(balance, String(drops));
}

async function fetchEvmNative(chainId, address, decimals = 18) {
  const key = etherscanKey();
  if (!key) return fail('ETH_SCAN_API_KEY is required for EVM native balance');
  if (!chainId) return fail('chainId missing', 'unsupported');

  const url = new URL(ETHERSCAN_V2);
  url.searchParams.set('chainid', String(chainId));
  url.searchParams.set('module', 'account');
  url.searchParams.set('action', 'balance');
  url.searchParams.set('address', address);
  url.searchParams.set('tag', 'latest');
  url.searchParams.set('apikey', key);

  const res = await queuedFetch(
    url,
    { signal: AbortSignal.timeout(25000) },
    { owner: 'snapshot', priority: 'high' },
  );
  const json = await res.json();
  const raw = json?.result;
  if (String(json.status) === '0' && /rate limit/i.test(`${json.message || ''} ${raw || ''}`)) {
    throw new Error(String(raw || json.message || 'Etherscan rate limit'));
  }
  if (raw == null || (typeof raw === 'string' && /[a-zA-Z]/.test(raw) && !/^\d+$/.test(raw))) {
    throw new Error(String(raw || json.message || 'Etherscan balance failed'));
  }
  const balance = Number(raw) / 10 ** decimals;
  if (!Number.isFinite(balance)) throw new Error(`Invalid EVM native balance: ${raw}`);
  return ok(balance, String(raw));
}

async function fetchDotNative(address, decimals = 10) {
  const base =
    process.env.SUBSCAN_DOT_API_URL?.trim() || 'https://polkadot.api.subscan.io';
  const key = process.env.SUBSCAN_API_KEY?.trim() || '';
  if (!key) return fail('SUBSCAN_API_KEY is required for DOT');

  const res = await fetch(`${base}/api/v2/scan/search`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': key,
    },
    body: JSON.stringify({ key: address }),
    signal: AbortSignal.timeout(25000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json?.code !== 0) {
    throw new Error(json?.message || `Subscan HTTP ${res.status}`);
  }
  const account = json?.data?.account;
  const free = account?.balance ?? account?.balance_lock == null
    ? account?.balance
    : account?.balance;
  // Subscan often returns human-readable balance string.
  const raw = account?.balance ?? account?.reserved ?? null;
  if (raw == null) {
    // Fallback: account endpoint
    const res2 = await fetch(`${base}/api/v2/scan/account`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': key,
      },
      body: JSON.stringify({ address }),
      signal: AbortSignal.timeout(25000),
    });
    const json2 = await res2.json().catch(() => ({}));
    const bal = json2?.data?.balance ?? json2?.data?.account?.balance;
    if (bal == null) throw new Error(json2?.message || 'Subscan DOT balance missing');
    const n = Number(bal);
    if (!Number.isFinite(n)) throw new Error(`Invalid DOT balance: ${bal}`);
    // If value looks like planck, scale down.
    const balance = n > 1e8 ? n / 10 ** decimals : n;
    return ok(balance, String(bal));
  }
  const n = Number(raw);
  if (!Number.isFinite(n)) throw new Error(`Invalid DOT balance: ${raw}`);
  const balance = n > 1e8 ? n / 10 ** decimals : n;
  return ok(balance, String(raw));
}

async function fetchFilNative(address) {
  const base = (process.env.FILFOX_API_URL || 'https://filfox.info/api/v1').replace(/\/$/, '');
  const res = await fetch(`${base}/address/${encodeURIComponent(address)}`, {
    signal: AbortSignal.timeout(25000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error || `Filfox HTTP ${res.status}`);
  const atto = json?.balance ?? json?.actor?.balance;
  if (atto == null) throw new Error('Filfox balance missing');
  const balance = Number(atto) / 1e18;
  if (!Number.isFinite(balance)) {
    // Filfox may already return human FIL
    const maybe = Number(atto);
    if (Number.isFinite(maybe) && maybe < 1e12) return ok(maybe, String(atto));
    throw new Error(`Invalid FIL balance: ${atto}`);
  }
  return ok(balance, String(atto));
}

async function fetchSuiNative(address, decimals = 9) {
  const key =
    process.env.BLOCKBERRY_API_KEY?.trim() ||
    process.env.SUI_API_KEY?.trim() ||
    '';
  const res = await fetch(
    `https://api.blockberry.one/sui/v1/accounts/${encodeURIComponent(address)}/balance`,
    {
      headers: {
        ...(key ? { 'x-api-key': key } : {}),
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(25000),
    },
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.message || `Blockberry HTTP ${res.status}`);
  const list = Array.isArray(json) ? json : [];
  const sui = list.find((c) => c.coinType === '0x2::sui::SUI') || list[0];
  if (!sui?.balance) return ok(0, '0');
  const balance = Number(sui.balance) / 10 ** decimals;
  if (!Number.isFinite(balance)) throw new Error(`Invalid SUI balance: ${sui.balance}`);
  return ok(balance, String(sui.balance));
}
