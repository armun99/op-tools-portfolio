import { db } from '../db/db.js';

/** Network codes used by balance / chain monitors (must match db.network_monitor rows) */
export const MONITORED_NETWORKS = [
  'TRX', 'BNB', 'ETH', 'SOL', 'TON', 'ARB', 'MATIC', 'SONIC', 'SUI', 'XRP', 'OP', 'BYBIT'
];

export function normalizeNetworkName(input) {
  if (input == null || String(input).trim() === '') return null;
  const u = String(input).trim().toUpperCase();
  if (u === 'OPTIMISM') return 'OP';
  return u;
}

export function isKnownMonitoredNetwork(code) {
  return MONITORED_NETWORKS.includes(code);
}

/** Returns true if checks for this network should run (default true if row missing). */
export async function isNetworkOn(networkCode) {
  return db.isNetworkMonitoringEnabled(networkCode);
}
