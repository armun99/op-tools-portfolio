/**
 * One-shot BCH health check: DB addresses + CryptoAPIs poll + monitor_health.
 * Usage (repo root): node services/transacteller/scripts/test-bch.mjs
 */
import '../src/bootstrap/loadEnv.js';
import { db } from '../src/config/database.js';
import { getMonitoringAddresses } from '../src/services/database/addressRepository.js';
import { fetchUtxoLatestTransactions } from '../src/services/blockchain/utxoLatestTransactions.js';
import { maskAddress } from '../src/utils/logRedaction.js';

const queryAsync = (sql, params = []) =>
  new Promise((resolve, reject) => {
    db.query(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
  });

function closeDb() {
  return new Promise((resolve) => {
    try {
      db.end(() => resolve());
    } catch {
      resolve();
    }
  });
}

async function main() {
  console.log('[BCH test] Loading monitoring addresses…');
  const addresses = await getMonitoringAddresses('BCH');
  console.log(`[BCH test] Monitored BCH addresses: ${addresses.length}`);
  if (addresses.length === 0) {
    console.log('[BCH test] FAIL: no BCH addresses in monitoring table — checker has nothing to poll.');
    await closeDb();
    process.exitCode = 2;
    return;
  }

  for (const a of addresses.slice(0, 5)) {
    console.log(`  - ${maskAddress(a)}`);
  }
  if (addresses.length > 5) console.log(`  … +${addresses.length - 5} more`);

  const healthTable =
    process.env.TRANSACTELLER_MONITOR_HEALTH_TABLE?.trim() || 'transacteller_monitor_health';
  try {
    const health = await queryAsync(
      `SELECT consecutive_failures, last_success_at, last_error_at, last_error_message, checker
       FROM \`${healthTable}\`
       WHERE checker = 'bch' OR network = 'BCH'
       ORDER BY consecutive_failures DESC
       LIMIT 10`,
    );
    console.log(`[BCH test] Monitor health rows: ${health.length}`);
    for (const h of health) {
      console.log(
        `  failures=${h.consecutive_failures} last_ok=${h.last_success_at || 'never'} last_err=${h.last_error_at || '—'} msg=${(h.last_error_message || '').slice(0, 120)}`,
      );
    }
  } catch (e) {
    console.log(`[BCH test] Health table query skipped: ${e.message}`);
  }

  const sample = addresses[0];
  console.log(`[BCH test] CryptoAPIs poll for ${maskAddress(sample)} (bitcoin-cash)…`);
  const started = Date.now();
  try {
    const items = await fetchUtxoLatestTransactions('bitcoin-cash', sample, {
      encodeAddress: true,
    });
    console.log(
      `[BCH test] OK: CryptoAPIs returned ${items.length} latest tx(s) in ${Date.now() - started}ms`,
    );
    if (items[0]) {
      const id = items[0].transactionId || items[0].id || items[0].hash || '?';
      console.log(`[BCH test] Sample tx id: ${String(id).slice(0, 24)}…`);
    }
    console.log('[BCH test] RESULT: BCH API path is working for at least one watched address.');
  } catch (e) {
    console.error(`[BCH test] FAIL: CryptoAPIs error after ${Date.now() - started}ms`);
    console.error(`  ${e.message}`);
    if (e.response?.status) console.error(`  HTTP ${e.response.status}`);
    process.exitCode = 1;
  } finally {
    await closeDb();
  }
}

main().catch(async (e) => {
  console.error('[BCH test] Unexpected:', e.message || e);
  process.exitCode = 1;
  await closeDb();
});
