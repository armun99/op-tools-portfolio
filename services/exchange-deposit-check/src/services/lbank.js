import { countNetworkStats } from '../networkStats.js';

/** Public LBank API — no API key required for deposit/withdraw config. */
const BASE_URL = 'https://api.lbkex.com';

export async function getLbankCurrencyInfo(currencyName) {
  try {
    const currency = currencyName.trim().toLowerCase();
    if (!currency) {
      return { success: false, message: 'نام ارز الزامی است' };
    }

    const url = new URL(`${BASE_URL}/v2/assetConfigs.do`);
    url.searchParams.set('assetCode', currency);

    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      const body = await response.text();
      return {
        success: false,
        message: 'خطا در دریافت اطلاعات از صرافی LBank',
        error: body,
      };
    }

    const json = await response.json();
    const ok = json.result === true || json.result === 'true';
    if (!ok) {
      return {
        success: false,
        message: `خطا در API LBank: ${json.error_code || json.msg || 'Unknown error'}`,
      };
    }

    const rows = Array.isArray(json.data) ? json.data : [];
    if (!rows.length) {
      return {
        success: false,
        message: `ارز ${currencyName.toUpperCase()} در صرافی LBank یافت نشد`,
      };
    }

    const networks = rows.map((row) => {
      const fee = row.assetFee || {};
      return {
        network: String(row.chainName || 'Main').toUpperCase(),
        depositEnable: Boolean(row.canDeposit),
        withdrawEnable: Boolean(row.canDraw),
        withdrawFee: fee.feeAmt != null ? String(fee.feeAmt) : '0',
        minDepositAmount: fee.minDepositAmt != null ? String(fee.minDepositAmt) : 'N/A',
        minWithdrawAmount: fee.minAmt != null ? String(fee.minAmt) : 'N/A',
        maxWithdrawAmount: 'N/A',
        contractInfo: row.contractInfo || null,
        hasMemo: Boolean(row.hasMemo),
      };
    });

    const stats = countNetworkStats(networks);
    const assetCode = String(rows[0].assetCode || currency).toUpperCase();

    return {
      success: true,
      currency: assetCode,
      currencyName: assetCode,
      exchange: 'LBank',
      ...stats,
      networks,
      fetchedAt: new Date().toISOString(),
    };
  } catch (error) {
    return {
      success: false,
      message: 'خطا در دریافت اطلاعات از صرافی LBank',
      error: error instanceof Error ? error.message : error,
    };
  }
}
