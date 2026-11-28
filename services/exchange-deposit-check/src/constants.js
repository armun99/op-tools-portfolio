export const EXCHANGE_DEPOSIT_EXCHANGES = ['mexc', 'kucoin', 'gate', 'bybit', 'coinex', 'lbank'];

export const EXCHANGE_DEPOSIT_LABELS = {
  mexc: 'MEXC',
  kucoin: 'KuCoin',
  gate: 'Gate.io',
  bybit: 'Bybit',
  coinex: 'CoinEx',
  lbank: 'LBank',
};

export const SUPPORTED_EXCHANGES = EXCHANGE_DEPOSIT_EXCHANGES.map((id) => ({
  id,
  name: EXCHANGE_DEPOSIT_LABELS[id],
  status: 'active',
  description: `${EXCHANGE_DEPOSIT_LABELS[id]} — پشتیبانی کامل`,
  features: ['deposit_status', 'withdraw_status', 'network_info', 'fees'],
}));
