import { db } from '../../config/database.js';
import { encryptHash, encryptTxParty } from '../../utils/transactionCrypto.js';
import {
    fetchTrxTransfersForSpendFee,
    fetchTrc20TransfersForSpendFee,
    fetchTransactionInfoForSpendFee,
    hasChainFeeTronKeys,
    USDT_TRC20,
} from './spendFeeTronClient.js';

const SPEND_FEE_TABLE = process.env.SPEND_FEE_TABLE?.trim() || 'spendFeeTable';
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let schemaReady = false;

const queryAsync = (sql, params = []) =>
    new Promise((resolve, reject) => {
        db.query(sql, params, (err, results) => {
            if (err) reject(err);
            else resolve(results);
        });
    });

/** Ensure wallet_address + unique hash so we can attribute fees to spend wallets. */
export async function ensureSpendFeeTableSchema() {
    if (schemaReady) return;

    await queryAsync(`
        CREATE TABLE IF NOT EXISTS \`${SPEND_FEE_TABLE}\` (
            id INT AUTO_INCREMENT PRIMARY KEY,
            hash VARCHAR(512) NOT NULL,
            energy_fee DECIMAL(18,6) DEFAULT NULL,
            net_fee DECIMAL(18,6) DEFAULT NULL,
            amount DECIMAL(36,6) DEFAULT NULL,
            currency VARCHAR(255) DEFAULT NULL,
            wallet_address VARCHAR(512) DEFAULT NULL,
            created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uk_spend_fee_hash (hash),
            INDEX idx_spend_fee_wallet_created (wallet_address, created_at)
        )
    `);

    const cols = await queryAsync(`SHOW COLUMNS FROM \`${SPEND_FEE_TABLE}\``);
    const names = new Set(cols.map((c) => c.Field));

    if (!names.has('wallet_address')) {
        await queryAsync(
            `ALTER TABLE \`${SPEND_FEE_TABLE}\` ADD COLUMN wallet_address VARCHAR(512) NULL AFTER currency`,
        );
        console.log(`[TRX fee] Added ${SPEND_FEE_TABLE}.wallet_address`);
    }

    try {
        await queryAsync(
            `ALTER TABLE \`${SPEND_FEE_TABLE}\` ADD UNIQUE KEY uk_spend_fee_hash (hash)`,
        );
        console.log(`[TRX fee] Added unique key on ${SPEND_FEE_TABLE}.hash`);
    } catch (err) {
        // already exists or duplicate hashes — ignore
        if (!String(err.message).includes('Duplicate')) {
            // Duplicate key name = OK; Duplicate entry = can't add unique yet
            if (!String(err.message).toLowerCase().includes('duplicate key name')) {
                console.warn(`[TRX fee] unique hash index: ${err.message}`);
            }
        }
    }

    try {
        await queryAsync(
            `ALTER TABLE \`${SPEND_FEE_TABLE}\` ADD INDEX idx_spend_fee_wallet_created (wallet_address, created_at)`,
        );
    } catch {
        // index may already exist
    }

    schemaReady = true;
}

const SPEND_TX_LIMIT = Math.min(
    50,
    Math.max(1, parseInt(process.env.CHAIN_FEE_TX_LIMIT || '50', 10) || 50),
);
/** Delay between per-hash fee lookups (ms) — keep gentle with dedicated keys */
const HASH_DELAY_TRX_MS = parseInt(process.env.CHAIN_FEE_HASH_DELAY_TRX_MS || '400', 10) || 400;
const HASH_DELAY_USDT_MS = parseInt(process.env.CHAIN_FEE_HASH_DELAY_USDT_MS || '500', 10) || 500;

async function getTronTransactions(address) {
    try {
        const data = await fetchTrxTransfersForSpendFee(address, { limit: SPEND_TX_LIMIT });
        const transactions = data.data || [];
        console.log(
            `[TRX fee] ${String(address).slice(-8)} TRX batch: ${transactions.length} tx(s) (limit=${SPEND_TX_LIMIT})`,
        );
        for (const tx of transactions) {
            await checkHash(tx.hash, address);
            await delay(HASH_DELAY_TRX_MS);
        }
    } catch (error) {
        console.error('[TRX fee] Error fetching TRX transfer data:', error.message);
    }
}

async function getUsdtTransactions(address, trc20Id = USDT_TRC20) {
    try {
        const data = await fetchTrc20TransfersForSpendFee(address, trc20Id, { limit: SPEND_TX_LIMIT });
        const transactions = data.data || [];
        console.log(
            `[TRX fee] ${String(address).slice(-8)} USDT batch: ${transactions.length} tx(s) (limit=${SPEND_TX_LIMIT})`,
        );
        for (const tx of transactions) {
            await checkHash(tx.hash, address);
            await delay(HASH_DELAY_USDT_MS);
        }
    } catch (error) {
        console.error('[TRX fee] Error fetching USDT transactions:', error.message);
    }
}

async function checkHash(txhash, walletAddress) {
    try {
        const response = await fetchTransactionInfoForSpendFee(txhash);
        const cost = response.cost || {};
        const contract_map = response.contract_map || {};
        const currency_check = contract_map[USDT_TRC20];

        const TrxAmountData = response.contractData || {};
        const UsdtAmountData = response.tokenTransferInfo || {};
        const energy_fee = cost.energy_fee ?? 0;
        const net_fee = cost.net_fee ?? 0;
        let currency;
        let amount;
        if (currency_check) {
            currency = 'USDT';
            amount = UsdtAmountData.amount_str ?? UsdtAmountData.amount ?? null;
        } else {
            currency = 'TRON';
            amount = TrxAmountData.amount ?? null;
        }

        await saveTransaction(txhash, energy_fee, net_fee, amount, currency, walletAddress);
    } catch (error) {
        console.error('[TRX fee] Error fetching transaction data:', error.message);
    }
}

async function saveTransaction(hash, energy_fee, net_fee, amount, currency, walletAddress) {
    await ensureSpendFeeTableSchema();

    const encHash = encryptHash(hash);
    const encWallet = walletAddress
        ? encryptTxParty(walletAddress, 'TRON')
        : null;

    try {
        await queryAsync(
            `INSERT INTO \`${SPEND_FEE_TABLE}\`
                (hash, energy_fee, net_fee, amount, currency, wallet_address)
             VALUES (?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                energy_fee = VALUES(energy_fee),
                net_fee = VALUES(net_fee),
                amount = COALESCE(VALUES(amount), amount),
                currency = COALESCE(VALUES(currency), currency),
                wallet_address = COALESCE(VALUES(wallet_address), wallet_address)`,
            [encHash, energy_fee, net_fee, amount, currency, encWallet],
        );
    } catch (err) {
        // Fallback if unique key missing: plain insert ignore duplicates by hash
        if (String(err.message).includes('Duplicate')) return;
        console.error('[TRX fee] Database error during insert:', err.message);
    }
}

/**
 * Monitor one spend wallet: native TRX + USDT TRC20 network fees → spendFeeTable.
 */
export const spendFeeCalculateorTrx = (address, cycle1, cycle2) => {
    void ensureSpendFeeTableSchema().catch((err) => {
        console.error('[TRX fee] Schema ensure failed:', err.message);
    });

    if (!hasChainFeeTronKeys()) {
        console.error(
            '[TRX fee] CHAIN_FEE_TRON_API_KEYS is missing — spend-wallet fee checks will fail. ' +
                'Set dedicated keys in .env (do not reuse main TRON_API_KEYS).',
        );
    }

    console.log(
        `[TRX fee] Watching spend wallet …${String(address).slice(-8)} ` +
            `(TRX every ${cycle1}ms, USDT every ${cycle2}ms, keys=CHAIN_FEE_TRON_API_KEYS)`,
    );

    setInterval(() => {
        void getTronTransactions(address);
    }, cycle1);

    setInterval(() => {
        void getUsdtTransactions(address, USDT_TRC20);
    }, cycle2);

    // First pass soon after boot
    setTimeout(() => {
        void getTronTransactions(address);
    }, 5000);
    setTimeout(() => {
        void getUsdtTransactions(address, USDT_TRC20);
    }, 8000);
};

export { SPEND_FEE_TABLE, USDT_TRC20 };
