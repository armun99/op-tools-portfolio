import '../bootstrap/loadEnv.js';

/** Single Etherscan API key (v2 API — shared across ETH, BSC, Polygon, L2s, etc.) */
export const ETH_SCAN_API_KEY = process.env.ETH_SCAN_API_KEY || '';

if (!ETH_SCAN_API_KEY) {
    console.warn('[config] ETH_SCAN_API_KEY is not set in .env');
}
