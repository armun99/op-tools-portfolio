import { startMonitorLoop } from '../monitoring/monitorRunner.js';
import { getAddressBookLookupMap } from '../database/addressRepository.js';
import {
  ensureInputTxSchema,
  listEnabledWatchAddresses,
} from '../database/inputTxRepository.js';
import { INPUT_TX_CHAINS, pollWatchedAddress } from './inputTxEvm.js';

/**
 * Poll watched hot wallets for inbound transfers from unknown senders.
 */
export function startInputTxMonitor(gapMs = 45_000) {
  startMonitorLoop({
    name: 'input-tx-monitor',
    gapMs,
    initialDelayMs: 12_000,
    run: async () => {
      await ensureInputTxSchema();
      const watches = await listEnabledWatchAddresses();
      if (!watches.length) return;
      const book = await getAddressBookLookupMap();
      let inserted = 0;
      for (const w of watches) {
        if (!INPUT_TX_CHAINS[w.network]) {
          console.warn(
            `[input-tx-monitor] Unsupported network ${w.network} for watch id=${w.id} — skip`,
          );
          continue;
        }
        try {
          const result = await pollWatchedAddress(w, book);
          inserted += result.inserted || 0;
        } catch (err) {
          console.error(
            `[input-tx-monitor] ${w.network} id=${w.id} failed:`,
            err?.message || err,
          );
        }
      }
      if (inserted > 0) {
        console.log(`[input-tx-monitor] cycle inserted ${inserted} transfer(s)`);
      }
    },
  });
  console.log('[input-tx-monitor] started (unknown inbound → UI + Telegram)');
}
