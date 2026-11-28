/** Network-specific low-balance alert styling (matches legacy BalanceGuard checkers). */
const NETWORK_ALERTS = {
    TRX: { emoji: '🔴', title: 'Low balance — Tron wallet' },
    BNB: { emoji: '🟡', title: 'Low balance — BNB wallet' },
    ETH: { emoji: '🔵', title: 'Low balance — Ethereum wallet' },
    TON: { emoji: '🔷', title: 'Low balance — TON wallet' },
    SOL: { emoji: '⚠️', title: 'Low balance — Solana wallet' },
    MATIC: { emoji: '🟣', title: 'Low balance — Polygon wallet' },
    ARB: { emoji: '🔵', title: 'Low balance — Arbitrum wallet' },
    SONIC: { emoji: '⚫️', title: 'Low balance — Sonic wallet' },
    SUI: { emoji: '🟢', title: 'Low balance — Sui wallet' },
    XRP: { emoji: '💧', title: 'Low balance — Ripple wallet' },
    OP: { emoji: '🟠', title: 'Low balance — Optimism wallet' },
};

const DEFAULT_ALERT = { emoji: '⚠️', title: 'Low balance — BalanceGuard' };

/**
 * @param {{
 *   network: string;
 *   label: string;
 *   symbol: string;
 *   formattedBalance: string;
 *   threshold: number | string;
 *   address?: string;
 * }} input
 */
export function buildLowBalanceAlert(input) {
    const cfg = NETWORK_ALERTS[input.network] ?? {
        ...DEFAULT_ALERT,
        title: `Low balance — ${input.network} wallet`,
    };

    const lines = [
        `${cfg.emoji} <b>${cfg.title}</b>`,
        `Wallet: <b>${input.label}</b>`,
        `Asset: <b>${input.symbol}</b>`,
        `Current: ${input.formattedBalance}`,
        `Threshold: ${input.threshold}`,
    ];

    if (input.address) {
        const suffix = input.address.length > 10 ? input.address.slice(-10) : input.address;
        lines.splice(3, 0, `Address: <code>${suffix}</code>`);
    }

    return lines.join('\n');
}

export { NETWORK_ALERTS };
