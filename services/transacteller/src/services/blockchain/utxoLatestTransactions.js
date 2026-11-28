import { cryptoApiClient } from './cryptoApiClient.js';

/** How many newest confirmed txs to pull per address per poll. */
const DEFAULT_LIMIT = 15;

function txKey(item) {
    return item?.transactionId || item?.id || item?.hash || null;
}

/**
 * Newest confirmed UTXO transactions only (CryptoAPIs addresses-latest).
 * Must use sortingOrder=descending — without it CryptoAPIs returns old txs first.
 *
 * @param {'bitcoin'|'litecoin'|'dogecoin'|'bitcoin-cash'|'dash'} blockchain
 * @param {string} address
 * @param {{ limit?: number, encodeAddress?: boolean }} [options]
 * @returns {Promise<object[]>}
 */
export async function fetchUtxoLatestTransactions(blockchain, address, options = {}) {
    const {
        limit = DEFAULT_LIMIT,
        encodeAddress = false,
    } = options;

    if (!address) return [];

    const pathAddress = encodeAddress ? encodeURIComponent(address) : address;
    const path = `/addresses-latest/utxo/${blockchain}/mainnet/${pathAddress}/transactions`;

    const response = await cryptoApiClient.get(path, {
        params: {
            limit,
            sortingOrder: 'descending',
        },
        validateStatus: (s) => s < 500,
    });

    if (typeof response.data === 'string' && response.data.includes('<!DOCTYPE html>')) {
        throw new Error(
            `CryptoAPIs returned HTML for ${blockchain} (${response.status})`,
        );
    }

    if (response.data?.error) {
        const code = response.data.error.code || 'unknown';
        const message = response.data.error.message || 'CryptoAPIs error';
        throw new Error(`CryptoAPIs ${blockchain}: ${code} — ${message}`);
    }

    if (!response.data?.data) {
        throw new Error(`CryptoAPIs ${blockchain}: invalid response structure`);
    }

    if (response.status !== 200) {
        throw new Error(`CryptoAPIs ${blockchain}: HTTP ${response.status}`);
    }

    const pageItems = response.data.data.items;
    if (!Array.isArray(pageItems) || pageItems.length === 0) {
        return [];
    }

    const byKey = new Map();
    for (const item of pageItems) {
        const key = txKey(item);
        if (key && !byKey.has(key)) {
            byKey.set(key, item);
        }
    }

    return [...byKey.values()];
}
