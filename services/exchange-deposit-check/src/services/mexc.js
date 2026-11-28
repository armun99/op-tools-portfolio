import { createHmac } from 'node:crypto';
import { getMexcCredentials } from '../env.js';
import { countNetworkStats } from '../networkStats.js';

const BASE_URL = 'https://api.mexc.com';

export async function getMexcCurrencyInfo(currencyName) {
  try {
    const { apiKey, secretKey } = getMexcCredentials();
    const timestamp = Date.now();
    const recvWindow = 5000;
    const queryString = `timestamp=${timestamp}&recvWindow=${recvWindow}`;
    const signature = createHmac('sha256', secretKey).update(queryString).digest('hex').toLowerCase();

    const url = new URL(`${BASE_URL}/api/v3/capital/config/getall`);
    url.searchParams.set('timestamp', String(timestamp));
    url.searchParams.set('recvWindow', String(recvWindow));
    url.searchParams.set('signature', signature);

    const response = await fetch(url, {
      headers: {
        'X-MEXC-APIKEY': apiKey,
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const body = await response.text();
      return {
        success: false,
        message: 'خطا در دریافت اطلاعات از صرافی MEXC',
        error: body,
      };
    }

    const currencies = await response.json();
    const currency = currencies.find((c) => c.coin.toUpperCase() === currencyName.toUpperCase());
    if (!currency) {
      return {
        success: false,
        message: `ارز ${currencyName.toUpperCase()} در صرافی MEXC یافت نشد`,
      };
    }

    const networks = currency.networkList.map((network) => ({
      network: network.network,
      depositEnable: network.depositEnable,
      withdrawEnable: network.withdrawEnable,
      withdrawFee: network.withdrawFee,
      minDepositAmount: network.minDepositAmount,
      minWithdrawAmount: network.minWithdrawAmount,
    }));

    const stats = countNetworkStats(networks);

    return {
      success: true,
      currency: currency.coin,
      currencyName: currency.Name,
      exchange: 'MEXC',
      ...stats,
      networks,
      fetchedAt: new Date().toISOString(),
    };
  } catch (error) {
    return {
      success: false,
      message: 'خطا در دریافت اطلاعات از صرافی MEXC',
      error: error instanceof Error ? error.message : error,
    };
  }
}
