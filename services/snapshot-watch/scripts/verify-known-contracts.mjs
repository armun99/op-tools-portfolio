import '../src/bootstrap/loadEnv.js';
import { knownContractsFor } from '../src/knownContracts.js';
import { NETWORK_USDT } from '../src/networks.js';

for (const net of Object.keys(NETWORK_USDT)) {
  if (NETWORK_USDT[net].kind !== 'evm') continue;
  const set = knownContractsFor(net);
  const usdt = String(NETWORK_USDT[net].usdtContract || '').toLowerCase();
  console.log(
    `${net}\t${set.size}\tusdt=${usdt ? set.has(usdt) : 'n/a'}`,
  );
}
