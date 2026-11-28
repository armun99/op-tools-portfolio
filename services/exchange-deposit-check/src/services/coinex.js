import { createHmac } from 'node:crypto';
import { getCoinexCredentials } from '../env.js';
import { countNetworkStats } from '../networkStats.js';

const BASE_URL = 'https://api.coinex.com';

function generateSignature(method, requestPath, timestamp, secretKey) {
  const preparedStr = method + requestPath + timestamp;
  return createHmac('sha256', secretKey).update(preparedStr).digest('hex').toLowerCase();
}

export async function getCoinexCurrencyInfo(currencyName) {
  try {
    const { accessId, secretKey } = getCoinexCredentials();
    const method = 'GET';
    const requestPath = '/v2/assets/all-deposit-withdraw-config';
    const timestamp = Date.now().toString();
    const signature = generateSignature(method, requestPath, timestamp, secretKey);

    const response = await fetch(`${BASE_URL}${requestPath}`, {
      headers: {
        'X-COINEX-KEY': accessId,
        'X-COINEX-SIGN': signature,
        'X-COINEX-TIMESTAMP': timestamp,
        'Content-Type': 'application/json',
      },
    });

    const json = await response.json();

    if (json.code !== 0) {
      return {
        success: false,
        message: `خطا در API CoinEx: ${json.message || 'Unknown error'}`,
        error: {
          code: json.code,
          message: json.message,
        },
      };
    }

    const currency = currencyName.toUpperCase();
    const assetConfig = (json.data ?? []).find(
      (item) => item.asset?.ccy?.toUpperCase() === currency,
    );

    if (!assetConfig) {
      return {
        success: false,
        message: `ارز ${currency} در صرافی CoinEx یافت نشد`,
      };
    }

    const { asset, chains } = assetConfig;
    const networks = [];

    if (chains && chains.length > 0) {
      for (const chain of chains) {
        networks.push({
          network: chain.chain,
          depositEnable: !!chain.deposit_enabled,
          withdrawEnable: !!chain.withdraw_enabled,
          withdrawFee: chain.withdrawal_fee || '0',
          minDepositAmount: chain.min_deposit_amount || 'N/A',
          minWithdrawAmount: chain.min_withdraw_amount || 'N/A',
          maxWithdrawAmount: 'N/A',
          safeConfirmations: chain.safe_confirmations || 'N/A',
        });
      }
    } else {
      networks.push({
        network: 'Main',
        depositEnable: !!asset.deposit_enabled,
        withdrawEnable: !!asset.withdraw_enabled,
        withdrawFee: '0',
        minDepositAmount: 'N/A',
        minWithdrawAmount: 'N/A',
        maxWithdrawAmount: 'N/A',
        safeConfirmations: 'N/A',
      });
    }

    const stats = countNetworkStats(networks);

    return {
      success: true,
      currency: asset.ccy,
      currencyName: asset.ccy,
      exchange: 'CoinEx',
      ...stats,
      networks,
      fetchedAt: new Date().toISOString(),
    };
  } catch (error) {
    return {
      success: false,
      message: 'خطا در دریافت اطلاعات از صرافی CoinEx',
      error: error instanceof Error ? error.message : error,
    };
  }
}
