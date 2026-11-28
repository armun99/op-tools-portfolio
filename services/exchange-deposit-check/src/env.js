function required(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export function getMexcCredentials() {
  return {
    apiKey: required('EXCHANGE_DEPOSIT_MEXC_API_KEY'),
    secretKey: required('EXCHANGE_DEPOSIT_MEXC_SECRET_KEY'),
  };
}

export function getKucoinCredentials() {
  return {
    apiKey: required('EXCHANGE_DEPOSIT_KUCOIN_API_KEY'),
    apiSecret: required('EXCHANGE_DEPOSIT_KUCOIN_API_SECRET'),
    passphrase: required('EXCHANGE_DEPOSIT_KUCOIN_PASSPHRASE'),
    keyVersion: process.env.EXCHANGE_DEPOSIT_KUCOIN_KEY_VERSION?.trim() || '3',
  };
}

export function getGateCredentials() {
  return {
    apiKey: required('EXCHANGE_DEPOSIT_GATE_API_KEY'),
    apiSecret: required('EXCHANGE_DEPOSIT_GATE_API_SECRET'),
  };
}

export function getBybitCredentials() {
  return {
    apiKey: required('EXCHANGE_DEPOSIT_BYBIT_API_KEY'),
    apiSecret: required('EXCHANGE_DEPOSIT_BYBIT_API_SECRET'),
  };
}

export function getCoinexCredentials() {
  return {
    accessId: required('EXCHANGE_DEPOSIT_COINEX_ACCESS_ID'),
    secretKey: required('EXCHANGE_DEPOSIT_COINEX_SECRET_KEY'),
  };
}
