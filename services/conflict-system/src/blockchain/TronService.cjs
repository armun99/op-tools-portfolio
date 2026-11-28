const axios = require('axios');
const { verifyWithRetry, buildUnifiedVerificationResult } = require('./verificationRetry.cjs');

class TronService {
    constructor() {
        this.apiUrl = 'https://apilist.tronscanapi.com/api/transaction-info';
        this.requestDelay = 150; // Delay between requests to respect rate limits
    }

    /**
     * Verify a single Tron transaction via Tronscan
     * @param {string} txHash - Transaction hash
     * @returns {Promise<{exists:boolean, success:boolean, transactionStatus?:string, blockNumber?:number, timestamp?:string, txHash?:string, error?:string}>}
     */
    async verifyTransaction(txHash) {
        try {
            if (!txHash) {
                return { exists: false, success: false, error: 'No tx hash provided' };
            }

            const url = `${this.apiUrl}?hash=${encodeURIComponent(txHash)}`;
            const { data } = await axios.get(url, { timeout: 10000, headers: { Accept: 'application/json' } });

            if (!data || typeof data !== 'object') {
                return { exists: false, success: false, error: 'Empty response', txHash };
            }

            // Tronscan returns contractRet: "SUCCESS" for successful transactions
            const contractRet = (data.contractRet || data.conttractRet || '').toString().toUpperCase();
            const isSuccess = contractRet === 'SUCCESS';

            // Optional fields if present
            const blockNumber = (typeof data.block === 'number' ? data.block : undefined) || (typeof data.blockNumber === 'number' ? data.blockNumber : undefined);
            const timestamp = data.timestamp ? new Date(data.timestamp).toISOString() : undefined;

            return {
                exists: true,
                success: isSuccess,
                transactionStatus: isSuccess ? 'Success' : 'Failed',
                blockNumber,
                timestamp,
                txHash
            };
        } catch (error) {
            if (error.response && error.response.status === 404) {
                return { exists: false, success: false, txHash };
            }
            return { exists: false, success: false, error: `API Error: ${error.message}`, txHash };
        }
    }

    /**
     * Unified processing similar to other services
     * @param {Array<Object>} transactions
     * @returns {Promise<Array<Object>>}
     */
    async processTransactionsUnified(transactions) {
        console.log(`🔍 Processing ${transactions.length} TRON transactions...`);
        const results = [];

        for (const transaction of transactions) {
            try {
                const txHash = transaction.tx_hash || transaction.txHash || transaction['Transaction Hash'];
                if (!txHash) {
                    results.push({
                        originalTransaction: transaction,
                        txHash: 'N/A',
                        exists: false,
                        transactionStatus: 'No Hash Provided',
                        success: false
                    });
                    continue;
                }

                const verificationResult = await verifyWithRetry(
                    () => this.verifyTransaction(txHash),
                    txHash,
                );

                results.push(buildUnifiedVerificationResult(transaction, txHash, verificationResult));

                // gentle delay for API
                await new Promise(r => setTimeout(r, this.requestDelay));
            } catch (err) {
                console.error('❌ Error processing TRON transaction:', err.message);
                results.push({
                    originalTransaction: transaction,
                    txHash: transaction.tx_hash || 'N/A',
                    exists: false,
                    transactionStatus: 'Verification Error',
                    success: false,
                    error: err.message
                });
            }
        }

        return results;
    }
}

module.exports = TronService;
