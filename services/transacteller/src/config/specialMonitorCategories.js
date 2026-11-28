/**
 * Categorized special monitors — each row maps to one init handler in startSpecialMonitors.js
 */
export const SPECIAL_MONITOR_CATEGORIES = Object.freeze({
    ETH_COLLECT: 'eth_collect',
    ETH_FEE: 'eth_fee',
    ETH_TERMINAL: 'eth_terminal',
    TRX_FEE_MONITOR: 'trx_fee_monitor',
    TRX_WITHDRAWAL_FEE: 'trx_withdrawal_fee',
    XRP: 'xrp',
});

export const SPECIAL_MONITOR_CATEGORY_LABELS = Object.freeze({
    [SPECIAL_MONITOR_CATEGORIES.ETH_COLLECT]: 'ETH Collect Wallet',
    [SPECIAL_MONITOR_CATEGORIES.ETH_FEE]: 'ETH Fee Wallet',
    [SPECIAL_MONITOR_CATEGORIES.ETH_TERMINAL]: 'ETH Terminal Wallet',
    [SPECIAL_MONITOR_CATEGORIES.TRX_FEE_MONITOR]: 'TRX Fee Monitor',
    [SPECIAL_MONITOR_CATEGORIES.TRX_WITHDRAWAL_FEE]: 'CLCT TRX',
    [SPECIAL_MONITOR_CATEGORIES.XRP]: 'XRP Monitor',
});
