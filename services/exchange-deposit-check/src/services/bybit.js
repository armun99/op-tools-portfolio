import { createHmac } from 'node:crypto';
import { getBybitCredentials } from '../env.js';
import { countNetworkStats } from '../networkStats.js';

const BASE_URL = 'https://api.bybit.com';

function generateSignature(timestamp, params, apiKey, apiSecret) {
  const queryString = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');
  const signaturePayload = timestamp + apiKey + queryString;
  return createHmac('sha256', apiSecret).update(signaturePayload).digest('hex');
}

export async function getBybitCurrencyInfo(currencyName) {
  try {
    const { apiKey, apiSecret } = getBybitCredentials();
    const timestamp = Date.now().toString();
    const params = { coin: currencyName.toUpperCase() };
    const signature = generateSignature(timestamp, params, apiKey, apiSecret);

    const url = new URL(`${BASE_URL}/v5/asset/coin/query-info`);
    url.searchParams.set('coin', params.coin);

    const response = await fetch(url, {
      headers: {
        'X-BAPI-API-KEY': apiKey,
        'X-BAPI-SIGN': signature,
        'X-BAPI-TIMESTAMP': timestamp,
        'Content-Type': 'application/json',
      },
    });

    const json = await response.json();

    if (json.retCode !== 0) {
      return {
        success: false,
        message: `خطا در API Bybit: ${json.retMsg || `retCode ${json.retCode}`}`,
        error: {
          retCode: json.retCode,
          retMsg: json.retMsg,
        },
      };
    }

    const coinInfo = json.result?.rows?.[0];
    if (!coinInfo) {
      return {
        success: false,
        message: `ارز ${currencyName.toUpperCase()} در صرافی Bybit یافت نشد`,
      };
    }

    const networks = [];

    if (coinInfo.chains && coinInfo.chains.length > 0) {
      for (const chain of coinInfo.chains) {
        networks.push({
          network: chain.chainType,
          networkCode: chain.chain,
          depositEnable: chain.chainDeposit === '1',
          withdrawEnable: chain.chainWithdraw === '1',
          withdrawFee: chain.withdrawFee || '0',
          minDepositAmount: chain.minDepositAmount || 'N/A',
          minWithdrawAmount: chain.minWithdrawAmount || 'N/A',
          maxWithdrawAmount: chain.maxWithdrawAmount || 'N/A',
          confirmTimes: chain.confirmTimes || 'N/A',
        });
      }
    } else {
      networks.push({
        network: 'Main',
        networkCode: 'MAIN',
        depositEnable: true,
        withdrawEnable: true,
        withdrawFee: '0',
        minDepositAmount: 'N/A',
        minWithdrawAmount: 'N/A',
        maxWithdrawAmount: 'N/A',
        confirmTimes: 'N/A',
      });
    }

    const stats = countNetworkStats(networks);

    return {
      success: true,
      currency: coinInfo.coin,
      currencyName: coinInfo.name,
      exchange: 'Bybit',
      ...stats,
      networks,
      fetchedAt: new Date().toISOString(),
    };
  } catch (error) {
    return {
      success: false,
      message: 'خطا در دریافت اطلاعات از صرافی Bybit',
      error: error instanceof Error ? error.message : error,
    };
  }
}
