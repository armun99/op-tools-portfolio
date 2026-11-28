/**
 * Snapshot Watch balance fetch.
 * EVM: Pro addresstokenbalance, then keep Transacteller-whitelisted contracts.
 * TRX / SOL / TON: USDT only.
 * BTC/BCH/DOGE/LTC/DASH/ADA/XRP/SONIC/DOT/FIL/SUI/KCC: native coin.
 */
import {
  fetchUsdtBalance,
  fetchEvmTokenHoldings,
  bumpEvmCooldown,
  bumpTronCooldown,
  bumpTonCooldown,
  randomRetryDelayMs,
} from './fetchUsdt.js';
import { fetchNativeBalance } from './fetchNative.js';
import { isNativeFetchKind } from './networks.js';

export {
  bumpEvmCooldown,
  bumpTronCooldown,
  bumpTonCooldown,
  randomRetryDelayMs,
  fetchEvmTokenHoldings,
};

/**
 * @param {import('./networks.js').BalanceConfig} cfg
 * @param {string} address
 */
export async function fetchAssetBalance(cfg, address) {
  if (!cfg) {
    return {
      balance: null,
      raw: null,
      status: 'unsupported',
      error: 'No balance config',
    };
  }

  try {
    if (isNativeFetchKind(cfg.kind)) {
      return await fetchNativeBalance(cfg, address);
    }

    switch (cfg.kind) {
      case 'evm-token':
        // Worker uses fetchEvmTokenHoldings for EVM; keep USDT fallback.
        return await fetchUsdtBalance(
          {
            network: cfg.network,
            kind: 'evm',
            chainId: cfg.chainId,
            usdtContract: cfg.contract,
            decimals: cfg.decimals,
          },
          address,
        );
      case 'tron-token':
      case 'sol-token':
      case 'ton-token':
        return await fetchUsdtBalance(
          {
            network: cfg.network,
            kind:
              cfg.kind === 'tron-token'
                ? 'tron'
                : cfg.kind === 'sol-token'
                  ? 'sol'
                  : 'ton',
            chainId: cfg.chainId,
            usdtContract: cfg.contract,
            decimals: cfg.decimals,
          },
          address,
        );
      default:
        return {
          balance: null,
          raw: null,
          status: 'unsupported',
          error: `Unsupported kind ${cfg.kind} for ${cfg.network}/${cfg.asset}`,
        };
    }
  } catch (err) {
    return {
      balance: null,
      raw: null,
      status: 'error',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
