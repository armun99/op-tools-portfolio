import axios from 'axios';
import { getEtherscanTxList } from './etherscanTxList.js';
import { isInboundToWatched, isUnknownSender } from './inputTxFilter.js';
import { insertInputTransfer } from '../database/inputTxRepository.js';

const ETHERSCAN_V2 = 'https://api.etherscan.io/v2/api';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const INPUT_TX_CHAINS = Object.freeze({
  ETH: 1,
  BSC: 56,
  ARB: 42161,
  POL: 137,
  OP: 10,
  BASE: 8453,
  AVAX: 43114,
});

function etherscanKey() {
  return (
    process.env.ETH_SCAN_API_KEY?.trim() ||
    process.env.ETHERSCAN_KEY?.trim() ||
    process.env.ETH_API_KEY?.trim() ||
    ''
  );
}

async function fetchAction(chainId, address, action, apiKey) {
  const params = {
    chainid: chainId,
    module: 'account',
    action,
    address,
    page: 1,
    offset: 40,
    startblock: 0,
    endblock: 99999999,
    sort: 'desc',
    apikey: apiKey,
  };
  const response = await axios.get(ETHERSCAN_V2, { params, timeout: 25000 });
  return getEtherscanTxList(response.data, { label: `input-tx ${action}` });
}

function mapTokenTx(tx, network) {
  const decimals = Number(tx.tokenDecimal) || 18;
  const raw = Number(tx.value);
  const amount = Number.isFinite(raw) ? raw / 10 ** decimals : 0;
  return {
    hash: String(tx.hash || ''),
    from: String(tx.from || ''),
    to: String(tx.to || ''),
    amount,
    tokenSymbol: String(tx.tokenSymbol || 'TOKEN').replace(/\0/g, '').slice(0, 64),
    contract_type: String(tx.contractAddress || ''),
    fee: Number(tx.gasUsed || 0) && Number(tx.gasPrice || 0)
      ? (Number(tx.gasUsed) * Number(tx.gasPrice)) / 1e18
      : 0,
    network,
  };
}

function mapNativeTx(tx, network) {
  const raw = Number(tx.value);
  const amount = Number.isFinite(raw) ? raw / 1e18 : 0;
  const symbol =
    network === 'BSC' ? 'BNB' : network === 'POL' ? 'POL' : network === 'AVAX' ? 'AVAX' : 'ETH';
  return {
    hash: String(tx.hash || ''),
    from: String(tx.from || ''),
    to: String(tx.to || ''),
    amount,
    tokenSymbol: symbol,
    contract_type: '',
    fee: Number(tx.gasUsed || 0) && Number(tx.gasPrice || 0)
      ? (Number(tx.gasUsed) * Number(tx.gasPrice)) / 1e18
      : 0,
    network,
  };
}

/**
 * @param {{ id: number, network: string, address: string, label: string }} watch
 * @param {Record<string, string>} addressBook
 */
export async function pollWatchedAddress(watch, addressBook) {
  const chainId = INPUT_TX_CHAINS[watch.network];
  if (!chainId) return { inserted: 0, skipped: 0 };

  const apiKey = etherscanKey();
  if (!apiKey) {
    console.warn('[input-tx] ETH_SCAN_API_KEY missing — skipping EVM poll');
    return { inserted: 0, skipped: 0 };
  }

  let tokenRows = [];
  let nativeRows = [];
  try {
    tokenRows = await fetchAction(chainId, watch.address, 'tokentx', apiKey);
  } catch (err) {
    console.warn(
      `[input-tx] ${watch.network} id=${watch.id} tokentx: ${err.message}`,
    );
  }
  await sleep(450);
  try {
    nativeRows = await fetchAction(chainId, watch.address, 'txlist', apiKey);
  } catch (err) {
    console.warn(
      `[input-tx] ${watch.network} id=${watch.id} txlist: ${err.message}`,
    );
  }

  const mapped = [
    ...tokenRows.map((tx) => mapTokenTx(tx, watch.network)),
    ...nativeRows
      .filter((tx) => String(tx.value || '0') !== '0')
      .map((tx) => mapNativeTx(tx, watch.network)),
  ];

  let inserted = 0;
  let skipped = 0;
  for (const row of mapped) {
    if (
      !isInboundToWatched({
        from: row.from,
        to: row.to,
        watchedAddress: watch.address,
      })
    ) {
      skipped += 1;
      continue;
    }
    if (!isUnknownSender(row.from, addressBook)) {
      skipped += 1;
      continue;
    }
    if (!row.hash || !(Number(row.amount) > 0)) {
      skipped += 1;
      continue;
    }
    const result = await insertInputTransfer({
      ...row,
      watched_label: watch.label || '',
    });
    if (result === 'inserted') inserted += 1;
  }

  if (inserted > 0) {
    console.log(
      `[input-tx] ${watch.network} #${watch.id} ${watch.label || watch.address.slice(0, 10)}… inserted ${inserted} unknown inbound`,
    );
  }
  return { inserted, skipped };
}
