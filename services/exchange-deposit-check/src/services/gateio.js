import { createHash, createHmac } from 'node:crypto';
import { getGateCredentials } from '../env.js';
import { countNetworkStats } from '../networkStats.js';

const HOST = 'https://api.gateio.ws';
const PREFIX = '/api/v4';
const PATH = '/wallet/currency_chains';

const cache = new Map();
const CACHE_TTL = 30_000;

function generateSignature(method, pathName, queryString, payloadString, timestamp, apiSecret) {
  const hashedPayload = createHash('sha512').update(payloadString || '').digest('hex');
  const signatureString = `${method}\n${pathName}\n${queryString || ''}\n${hashedPayload}\n${timestamp}`;
  return createHmac('sha512', apiSecret).update(signatureString).digest('hex');
}

export async function getGateCurrencyInfo(currencyName) {
  const cacheKey = `gateio_${currencyName.toLowerCase()}`;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data;
  }

  try {
    const { apiKey, apiSecret } = getGateCredentials();
    const method = 'GET';
    const queryParam = `currency=${currencyName.toLowerCase()}`;
    const pathName = `${PREFIX}${PATH}`;
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signature = generateSignature(method, pathName, queryParam, '', timestamp, apiSecret);

    const response = await fetch(`${HOST}${pathName}?${queryParam}`, {
      headers: {
        KEY: apiKey,
        Timestamp: timestamp,
        SIGN: signature,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
    });

    if (response.status === 404) {
      return {
        success: false,
        message: `ارز ${currencyName.toUpperCase()} در صرافی Gate.io یافت نشد`,
      };
    }

    if (!response.ok) {
      const errorBody = await response.json().catch(() => null);
      const message =
        errorBody && typeof errorBody === 'object' && 'message' in errorBody
          ? `خطا در API Gate.io: ${String(errorBody.message)}`
          : 'خطا در دریافت اطلاعات از صرافی Gate.io';
      return { success: false, message, error: errorBody };
    }

    const data = await response.json();

    if (!data.length) {
      return {
        success: false,
        message: `ارز ${currencyName.toUpperCase()} در صرافی Gate.io یافت نشد`,
      };
    }

    const networks = data.map((network) => {
      const depositEnabled = network.is_deposit_disabled === 0;
      const withdrawEnabled = network.is_withdraw_disabled === 0;
      return {
        network: network.name_en || network.chain,
        chain: network.chain,
        depositEnable: depositEnabled,
        withdrawEnable: withdrawEnabled,
        withdrawFee: network.withdraw_fee || '0',
        minDepositAmount: network.min_deposit_amount || 'N/A',
        minWithdrawAmount: network.min_withdraw_amount || 'N/A',
        maxWithdrawAmount: network.max_withdraw_amount || 'N/A',
        contractAddress: network.contract_address || 'N/A',
      };
    });

    const stats = countNetworkStats(networks);
    const currencyDisplayName = (data[0].currency || currencyName).toUpperCase();

    const result = {
      success: true,
      currency: currencyDisplayName,
      currencyName: `${currencyDisplayName} Currency`,
      exchange: 'Gate.io',
      ...stats,
      networks,
      fetchedAt: new Date().toISOString(),
    };

    cache.set(cacheKey, { data: result, timestamp: Date.now() });
    if (cache.size > 100) {
      const firstKey = cache.keys().next().value;
      if (firstKey) cache.delete(firstKey);
    }

    return result;
  } catch (error) {
    return {
      success: false,
      message: 'خطا در دریافت اطلاعات از صرافی Gate.io',
      error: error instanceof Error ? error.message : error,
    };
  }
}
