/**
 * Known Solana SPL mint addresses → symbol.
 * Limits come from transacteller_limits when symbol matches; defaultLimit is fallback.
 */
export const SPL_TOKEN_REGISTRY = {
    EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: { symbol: 'USDC', defaultLimit: 1000 },
    Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: { symbol: 'USDT', defaultLimit: 1000 },
    HeLp6NuQkmYB4pYWo2zYs22mESHXPQYzXbB8n4V98jwC: { symbol: 'ai16z', defaultLimit: 1 },
    JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN: { symbol: 'JUP', defaultLimit: 1 },
    DF8PTmxCBXLGo7iCUe8BwWxTPf2fYBQR4Xm1z4jMZqW2: { symbol: 'TRUMP', defaultLimit: 1 },
    DzPYCL9R5Ht4AFX6PY1NdjasKoKVp6XcrBvwbNs8etQe: { symbol: 'MEW', defaultLimit: 1 },
    '6LA8hRnXNQcGqKwY5oTFVBRPZRgRL7578HV465jsqBiX': { symbol: 'PNUT', defaultLimit: 1 },
    '2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv': { symbol: 'PENGU', defaultLimit: 1 },
    ED5nyyWEzpPPiWimP8vYm7sD7TD3LAt3Q3gRTWHzPJBY: { symbol: 'MOODENG', defaultLimit: 1 },
    DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263: { symbol: 'bonk', defaultLimit: 1 },
    EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm: { symbol: 'WIF', defaultLimit: 1 },
    '7i5KKsX2weiTkry7jA4ZwSuXGhs5eJBEjY8vVxR4pfRx': { symbol: 'GMT', defaultLimit: 1 },
    PAWSxhjTyNJELywYiYTxCN857utnYmWXu7Q59Vgn6ZQ: { symbol: 'PAWS', defaultLimit: 1 },
    BZLbGTNCSFfoth2GYDtwr7e4imWzpR5jqcUuGEwr646K: { symbol: 'IO', defaultLimit: 1 },
    ukHH6c7mMyiWCf1b9pnWe25TSpkDDt3H5pQZgZ74J82: { symbol: 'BOME', defaultLimit: 1 },
    WENWENvqqNya429ubCdR81ZmD69brwQaaBYY6p3LCpk: { symbol: 'WEN', defaultLimit: 1 },
};

export function resolveSplTokenSymbol(contractAddress, movement = {}) {
    if (movement.tokenSymbol) return movement.tokenSymbol;
    if (movement.symbol) return movement.symbol;
    const known = SPL_TOKEN_REGISTRY[contractAddress];
    if (known?.symbol) return known.symbol;
    if (!contractAddress) return 'SPL';
    return `SPL:${contractAddress.slice(0, 6)}`;
}

export function resolveSplTokenLimit(symbol, contractAddress, limits) {
    if (limits[symbol] != null) return parseFloat(limits[symbol]);
    const known = SPL_TOKEN_REGISTRY[contractAddress];
    if (known?.defaultLimit != null) return known.defaultLimit;
    return 1;
}
