import { canonicalizeAsset } from '../src/assetAliases.js';

const cases = [
  ['USDT', null, 'USDT'],
  ['USDT0', null, 'USDT'],
  ['USD0', null, 'USDT'],
  ['USDT0', null, 'USDT'],
  ['USD₮0', null, 'USDT'],
  ['USDC-AF88D0', null, 'USDC'],
  ['BSC-USD', null, 'USDT'],
  ['USDT-94B008', null, 'USDT'], // real OP
  ['USDT-DAC17F', null, 'USDT'], // real ETH
  ['USDT-376877', null, 'USDT-376877'], // spam — must NOT fold
  ['USDT-959CD7', null, 'USDT-959CD7'],
  ['USDC', null, 'USDC'],
  ['WETH', null, 'ETH'],
  ['WBTC', null, 'WBTC'],
  ['BTCB', null, 'BTCB'],
  ['BTC', null, 'BTC'],
];

let failed = 0;
for (const [asset, tokenAddress, want] of cases) {
  const got = canonicalizeAsset({ asset, tokenAddress });
  const ok = got === want;
  if (!ok) failed += 1;
  console.log(`${ok ? 'ok' : 'FAIL'} ${asset} → ${got} (want ${want})`);
}
process.exit(failed ? 1 : 0);
