import { initEthCollect } from '../blockchain/ethcollectwallets.js';
import { initEthFee } from '../blockchain/ethfeewallets.js';
import { initEthTerminal } from '../blockchain/ethterminalwallet.js';
import { monitorfeeaddresstrx } from '../blockchain/trxspendfee.js';
import { spendFeeCalculateorTrx } from '../blockchain/trxwithdrawalfee.js';
import { SPECIAL_MONITOR_CATEGORIES } from '../../config/specialMonitorCategories.js';
import { getEnabledSpecialMonitors } from '../database/specialMonitorRepository.js';

const HANDLERS = Object.freeze({
    [SPECIAL_MONITOR_CATEGORIES.ETH_COLLECT]: (row) => {
        initEthCollect(row.address, row.cycleMs);
    },
    [SPECIAL_MONITOR_CATEGORIES.ETH_FEE]: (row) => {
        initEthFee(row.address, row.cycleMs);
    },
    [SPECIAL_MONITOR_CATEGORIES.ETH_TERMINAL]: (row) => {
        initEthTerminal(row.address, row.cycleMs);
    },
    [SPECIAL_MONITOR_CATEGORIES.TRX_FEE_MONITOR]: (row) => {
        monitorfeeaddresstrx(row.address, row.cycleMs);
    },
    [SPECIAL_MONITOR_CATEGORIES.TRX_WITHDRAWAL_FEE]: (row) => {
        if (row.cycleMs2 == null) {
            throw new Error('cycle_ms_2 is required for CLCT TRX');
        }
        spendFeeCalculateorTrx(row.address, row.cycleMs, row.cycleMs2);
    },
    [SPECIAL_MONITOR_CATEGORIES.XRP]: (row) => {
        // XRP is started once from index.js (initXrp) and polls all network=XRP monitoring addresses.
        // Legacy special-monitor rows must not start a second loop with wrong args.
        console.warn(
            `[special-monitors] Skipping XRP id=${row.id} — covered by initXrp() in index.js`,
        );
    },
});

export async function startSpecialMonitors() {
    let rows;
    try {
        rows = await getEnabledSpecialMonitors();
    } catch (err) {
        console.error('[special-monitors] Failed to load from database:', err.message);
        return;
    }

    if (rows.length === 0) {
        console.warn(
            '[special-monitors] No enabled rows — create table and run: node scripts/seed-special-monitors.js',
        );
        return;
    }

    let started = 0;
    for (const row of rows) {
        const handler = HANDLERS[row.category];
        if (!handler) {
            console.warn(`[special-monitors] Unknown category "${row.category}" (id=${row.id}), skipping`);
            continue;
        }

        try {
            handler(row);
            started += 1;
            console.log(`[special-monitors] Started ${row.category} id=${row.id}`);
        } catch (err) {
            console.error(`[special-monitors] Failed id=${row.id} (${row.category}):`, err.message);
        }
    }

    console.log(`[special-monitors] ${started}/${rows.length} monitor(s) started`);
}
