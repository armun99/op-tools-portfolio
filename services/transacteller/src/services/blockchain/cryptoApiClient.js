/**
 * Shared axios instance for CryptoAPIs.io — forces IPv4 to avoid IPv6 bans.
 */
import axios from 'axios';
import https from 'https';
import http from 'http';
import { ENV_PATH } from '../../bootstrap/loadEnv.js';

const BASE_URL = 'https://rest.cryptoapis.io';

// Force IPv4 for all outbound connections to CryptoAPIs
const httpsAgent = new https.Agent({ family: 4 });
const httpAgent  = new http.Agent({ family: 4 });

export const cryptoApiClient = axios.create({
    baseURL: BASE_URL,
    timeout: 30000,
    httpsAgent,
    httpAgent,
    headers: {
        'Content-Type': 'application/json',
    },
});

cryptoApiClient.interceptors.request.use((config) => {
    const key = process.env.BTC_API_KEY;
    if (!key) {
        return Promise.reject(
            new Error(`BTC_API_KEY is not set. Add it to ${ENV_PATH}`)
        );
    }
    config.headers['x-api-key'] = key;
    return config;
});

cryptoApiClient.interceptors.response.use(
    (res) => res,
    (err) => {
        const status = err.response?.status;
        const code   = err.response?.data?.error?.code;
        if (status === 403 && code === 'banned_ip_address') {
            console.error('[CryptoAPI] IP banned — contact support@cryptoapis.io to unban');
        }
        return Promise.reject(err);
    }
);
