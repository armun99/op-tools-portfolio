import './src/bootstrap/loadEnv.js';
import { etherscanQueueReady } from './src/bootstrap/etherscanQueue.js';
import { config } from './src/db/config/config.js';
import { startMonitorEngine } from './src/monitors/monitorEngine.js';

const evmKey = config.apis.etherscanKey;
if (evmKey) {
    console.log(`[BalanceGuard] EVM API key loaded (${evmKey.slice(0, 4)}…${evmKey.slice(-4)})`);
} else {
    console.warn('[BalanceGuard] ETH_SCAN_API_KEY is missing — EVM balance checks will fail');
}

await etherscanQueueReady;

console.log('[BalanceGuard] Starting custom balance monitor engine...');
startMonitorEngine();
