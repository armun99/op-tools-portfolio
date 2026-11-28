import { createHmac } from 'node:crypto';
import { getKucoinCredentials } from '../env.js';
import { countNetworkStats } from '../networkStats.js';

const BASE_URL = 'https://api.kucoin.com';

function generateSignature(timestamp, method, endpoint, body, apiSecret) {
  const prehash = timestamp + method + endpoint + body;
  return createHmac('sha256', apiSecret).update(prehash).digest('base64');
}

function generatePassphraseSignature(passphrase, apiSecret) {
  return createHmac('sha256', apiSecret).update(passphrase).digest('base64');
}

export async function getKucoinCurrencyInfo(currencyName) {
  try {
    const { apiKey, apiSecret, passphrase, keyVersion } = getKucoinCredentials();
    const method = 'GET';
    const endpoint = `/api/v2/currencies/${currencyName.toUpperCase()}`;
    const timestamp = Date.now().toString();
    const body = '';
    const signature = generateSignature(timestamp, method, endpoint, body, apiSecret);
    const passphraseSignature = generatePassphraseSignature(passphrase, apiSecret);

    const response = await fetch(`${BASE_URL}${endpoint}`, {
      headers: {
        'KC-API-KEY': apiKey,
        'KC-API-SIGN': signature,
        'KC-API-TIMESTAMP': timestamp,
        'KC-API-PASSPHRASE': passphraseSignature,
        'KC-API-KEY-VERSION': keyVersion,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
    });

    if (response.status === 404) {
      return {
        success: false,
        message: `ارز ${currencyName.toUpperCase()} در صرافی KuCoin یافت نشد`,
      };
    }

    if (!response.ok) {
      const errorBody = await response.text();
      return {
        success: false,
        message: 'خطا در دریافت اطلاعات از صرافی KuCoin',
        error: errorBody,
      };
    }

    const json = await response.json();
    const data = json.data;
    if (!data) {
      return {
        success: false,
        message: `ارز ${currencyName.toUpperCase()} در صرافی KuCoin یافت نشد`,
      };
    }

    const networks = [];

    if (data.chains && data.chains.length > 0) {
      for (const chain of data.chains) {
        networks.push({
          network: chain.chainName,
          depositEnable: chain.isDepositEnabled,
          withdrawEnable: chain.isWithdrawEnabled,
          withdrawFee: chain.withdrawalMinFee || chain.withdrawFeeRate || chain.withdrawFee || '0',
          minDepositAmount: chain.depositMinSize || 'N/A',
          minWithdrawAmount: chain.withdrawalMinSize || 'N/A',
          maxWithdrawAmount: chain.maxWithdraw || 'N/A',
          contractAddress: chain.contractAddress || 'N/A',
        });
      }
    } else {
      networks.push({
        network: 'Main',
        depositEnable: !!data.isDepositEnabled,
        withdrawEnable: !!data.isWithdrawEnabled,
        withdrawFee: data.withdrawalMinFee || data.withdrawFeeRate || data.withdrawFee || '0',
        minDepositAmount: 'N/A',
        minWithdrawAmount: data.withdrawalMinSize || 'N/A',
        maxWithdrawAmount: 'N/A',
        contractAddress: data.contractAddress || 'N/A',
      });
    }

    const stats = countNetworkStats(networks);

    return {
      success: true,
      currency: data.currency,
      currencyName: data.fullName || data.name || data.currency,
      exchange: 'KuCoin',
      ...stats,
      networks,
      fetchedAt: new Date().toISOString(),
    };
  } catch (error) {
    return {
      success: false,
      message: 'خطا در دریافت اطلاعات از صرافی KuCoin',
      error: error instanceof Error ? error.message : error,
    };
  }
}
