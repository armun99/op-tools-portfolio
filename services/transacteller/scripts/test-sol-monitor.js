#!/usr/bin/env node
/**
 * Run one Solana monitor cycle (native SOL + SPL tokens).
 *
 *   npm run test:sol-monitor
 *
 * Needs: BTC_API_KEY (CryptoAPIs), DB_*, and SOL rows in transacteller_addresses.
 */
import '../src/bootstrap/loadEnv.js';
import { getMonitoringAddressEntries } from '../src/services/database/addressRepository.js';
import { runSolMonitoringCycle } from '../src/services/blockchain/solanaCryptoapi.js';
import { maskAddress } from '../src/utils/logRedaction.js';

if (!process.env.BTC_API_KEY?.trim()) {
    console.error('BTC_API_KEY is not set in .env (CryptoAPIs key).');
    process.exit(1);
}

const entries = await getMonitoringAddressEntries('SOL');
if (!entries.length) {
    console.error('No SOL addresses in transacteller_addresses — add one first.');
    process.exit(1);
}

console.log(`Found ${entries.length} SOL address(es) to scan:`);
for (const entry of entries) {
    const label = entry.label ? ` (${entry.label})` : '';
    console.log(`  - ${maskAddress(entry.address)}${label}`);
}

await runSolMonitoringCycle();
console.log('Done.');
