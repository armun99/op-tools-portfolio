import './src/bootstrap/logRedaction.js';
import { etherscanQueueReady } from './src/bootstrap/etherscanQueue.js';

import { initTrxTX } from './src/services/blockchain/checkTronHW1.js';
import { initBscTX } from './src/services/blockchain/checkBscToken.js';
import { initEthTX } from './src/services/blockchain/checkEthHW.js';
import {
  CHeckDB,
  startUsdtOnBscCheck,
  startInputTransfersTelegramCheck,
} from './src/services/database/checkDB.js';
import { HUGE_TRANSFERS_TABLE, INPUT_TRANSFERS_TABLE } from './src/config/tables.js';
import { startInputTxMonitor } from './src/services/blockchain/inputTxMonitor.js';
import { initTon } from './src/services/blockchain/tonCheck.js';
import { initarb } from './src/services/blockchain/arbCheck.js';
import { initmatic } from './src/services/blockchain/maticCheck.js';
import { initOp } from './src/services/blockchain/OPCheck.js';
import { initSonicTX } from './src/services/blockchain/SonicCheck.js';
import { initBnbTX } from './src/services/blockchain/bnb.js';
import { initEthCoinTX } from './src/services/blockchain/eth.js';
import { initEthCoin_arb_TX } from './src/services/blockchain/Eth_Arb.js';
import { initEthCoin_op_TX } from './src/services/blockchain/Eth_op.js';
import { initPOL } from './src/services/blockchain/matic.js';
import { initBttTX } from './src/services/blockchain/bttcheck.js';
import { initbaseTX } from './src/services/blockchain/base.js';
import { initAvaxTokensTX } from './src/services/blockchain/avaxtokens.js';
import { initavaxCoinTX } from './src/services/blockchain/avax.js';
import getEthPrice from './src/services/blockchain/ethPrice.js';
import getEthPriceKucoin from './src/services/blockchain/ethPriceKucoin.js';
import getBtcPrice from './src/services/blockchain/btcPrice.js';
import { initbtc } from './src/services/blockchain/BtcCheck.js';
import { initltc } from './src/services/blockchain/LtcCheck.js';
import { initdoge } from './src/services/blockchain/DogeCheck.js';
import { initbch } from './src/services/blockchain/BchCheck.js';
import { initdash } from './src/services/blockchain/DashCheck.js';
import { initCardanoTX } from './src/services/blockchain/cardano.js';
import { initSolCryptoAPI } from './src/services/blockchain/solanaCryptoapi.js';
import { initDot } from './src/services/blockchain/dotCheck.js';
import { initSui } from './src/services/blockchain/suiCheck.js';
import { initFil } from './src/services/blockchain/filCheck.js';
import { initXrp } from './src/services/blockchain/xrp.js';
import { getSnapshotQuietWindowConfig } from '@op-tools/snapshot-quiet-window';
import { ensureMonitorHealthTable } from './src/services/monitoring/monitorHealth.js';
import { startSpecialMonitors } from './src/services/monitoring/startSpecialMonitors.js';

const quietCfg = getSnapshotQuietWindowConfig();
if (quietCfg.enabled) {
  console.log(
    `[transacteller] Snapshot quiet window: monitors keep running, Etherscan queue yields **:${String(quietCfg.startMinute).padStart(2, '0')}–**:00 ${quietCfg.timeZone}`,
  );
}

await etherscanQueueReady;

// ── BTC QuickNode webhook (parked) ───────────────────────────────────────────
// Code kept under src/services/webhook/ + webhook-only.js for later reuse.
// To re-enable: import { startWebhookServer }, call it (or run webhook-only.js),
// and stop initbtc() below so you do not double-process BTC.
// import { startWebhookServer } from './src/services/webhook/webhookServer.js';
// if (process.env.START_WEBHOOK_SERVER !== 'false') startWebhookServer();
console.log('[webhook] BTC QuickNode webhook parked — BTC uses CryptoAPIs (initbtc)');

// HW fee Telegram reporter moved to services/chain-fee (op-tools-chain-fee).
CHeckDB(HUGE_TRANSFERS_TABLE);

// Initialize USDT BSC check
startUsdtOnBscCheck(HUGE_TRANSFERS_TABLE);

// Unknown inbound to watched hot wallets → UI + Telegram
startInputTxMonitor();
startInputTransfersTelegramCheck(INPUT_TRANSFERS_TABLE);

void ensureMonitorHealthTable().catch((err) => {
  console.error('[monitor-health] Failed to ensure table:', err.message);
});

// ── TRON ─────────────────────────────────────────────────────────────────────
initTrxTX();

// ── EVM ──────────────────────────────────────────────────────────────────────
initarb();
initEthCoin_arb_TX();
initBnbTX();
initBscTX();
initEthTX();
initEthCoinTX();
initSonicTX();
initPOL();
initmatic();
initEthCoin_op_TX();
initOp();

// ── Other chains ──────────────────────────────────────────────────────────────
initSolCryptoAPI();
initTon();
initbaseTX();
initAvaxTokensTX();
initavaxCoinTX();
initBttTX();
initCardanoTX();
initDot();
initSui();
initFil();
initXrp();

// ── UTXO (CryptoAPIs per-address) ────────────────────────────────────────────
initbtc();
initltc();
initdoge();
initbch();
initdash();

// ── Price feeds ───────────────────────────────────────────────────────────────
setInterval(() => { getEthPrice(); }, 900000);
setInterval(() => { getEthPriceKucoin(); }, 900000);
setInterval(() => { getBtcPrice(); }, 900000);

// ── DB-driven special monitors (ETH collect/fee/terminal, TRX fee, XRP) ──────
startSpecialMonitors().catch((err) => {
  console.error('[special-monitors] Startup failed:', err);
});
