// 42161
// PEZWTXDVJJSC8E4GVYXGNYYI1JIXDTI621

const axios = require('axios');
const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');
const { verifyWithRetry, buildUnifiedVerificationResult } = require('./verificationRetry.cjs');

class ArbitrumService {
    constructor() {
        this.apiUrl = 'https://api.etherscan.io/v2/api';
        this.apiKey = process.env.CONFLICT_ARB_SCAN_API_KEY || process.env.ETH_SCAN_API_KEY || '';
        this.chainId = 42161; // Arbitrum One chain ID
        this.requestDelay = 150; // Delay between requests to respect rate limits
    }

    /**
     * Process uploaded file: find Arbitrum transactions, verify them, add status column
     * @param {string} filePath - Path to uploaded file
     * @param {string} originalName - Original filename
     * @returns {Object} Result with processed file path and summary
     */
    async processFile(filePath, originalName) {
        console.log(' Processing file for Arbitrum transactions...');

        try {
            // Parse the uploaded file
            const data = this.parseFile(filePath, originalName);

            // Find Arbitrum transactions
            const arbitrumTransactions = this.filterArbitrumTransactions(data);
            console.log(` Found ${arbitrumTransactions.length} Arbitrum transactions`);

            if (arbitrumTransactions.length === 0) {
                return {
                    success: false,
                    message: 'No Arbitrum transactions found in the uploaded file',
                    arbitrumCount: 0
                };
            }

            // Verify each Arbitrum transaction
            const verifiedData = await this.verifyAndUpdateTransactions(data, arbitrumTransactions);

            // Save the updated file
            const outputPath = this.saveUpdatedFile(verifiedData, originalName);

            return {
                success: true,
                message: `Successfully processed ${arbitrumTransactions.length} Arbitrum transactions`,
                arbitrumCount: arbitrumTransactions.length,
                outputPath: outputPath,
                filename: path.basename(outputPath)
            };

        } catch (error) {
            console.error(' Error processing file:', error.message);
            throw error;
        }
    }

    /**
     * Process transactions with unified approach
     * @param {Array} transactions - Array of Arbitrum transactions to process
     * @returns {Array} Array of verification results
     */
    async processTransactionsUnified(transactions) {
        console.log(` Processing ${transactions.length} Arbitrum transactions...`);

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

                // Add small delay to respect API rate limits
                await new Promise(resolve => setTimeout(resolve, this.requestDelay));

            } catch (error) {
                console.error(` Error processing Arbitrum transaction:`, error.message);
                results.push({
                    originalTransaction: transaction,
                    txHash: transaction.tx_hash || 'N/A',
                    exists: false,
                    transactionStatus: 'Verification Error',
                    success: false,
                    error: error.message
                });
            }
        }

        return results;
    }

    /**
     * Process file with unified data approach: verify Arbitrum transactions and update the unified dataset
     * @param {string} filePath - Path to uploaded file
     * @param {string} originalName - Original filename
     * @param {Array} unifiedData - Unified dataset to update
     * @returns {Object} Result with processed data and summary
     */
    async processFileUnified(filePath, originalName, unifiedData) {
        console.log(' Processing Arbitrum transactions in unified mode...');

        try {
            // Find Arbitrum transactions in the unified data
            const arbitrumTransactions = this.filterArbitrumTransactions(unifiedData);
            console.log(` Found ${arbitrumTransactions.length} Arbitrum transactions`);

            if (arbitrumTransactions.length === 0) {
                return {
                    success: false,
                    message: 'No Arbitrum transactions found',
                    arbitrumCount: 0,
                    processedData: unifiedData
                };
            }

            // Verify each Arbitrum transaction and update unified data
            const updatedData = await this.verifyAndUpdateTransactionsUnified(unifiedData, arbitrumTransactions);

            return {
                success: true,
                message: `Successfully processed ${arbitrumTransactions.length} Arbitrum transactions`,
                arbitrumCount: arbitrumTransactions.length,
                processedData: updatedData
            };

        } catch (error) {
            console.error(' Error processing Arbitrum transactions:', error.message);
            throw error;
        }
    }

    /**
     * Parse uploaded file (Excel or JSON)
     * @param {string} filePath - Path to file
     * @param {string} originalName - Original filename
     * @returns {Array} Parsed data
     */
    parseFile(filePath, originalName) {
        const ext = path.extname(originalName).toLowerCase();

        if (ext === '.json') {
            const content = fs.readFileSync(filePath, 'utf8');
            return JSON.parse(content);
        } else if (ext === '.xlsx' || ext === '.xls') {
            const workbook = XLSX.readFile(filePath);
            const sheetName = workbook.SheetNames[0]; // Use first sheet
            return XLSX.utils.sheet_to_json(workbook.Sheets[sheetName]);
        } else {
            throw new Error('Unsupported file format');
        }
    }

    /**
     * Filter transactions that belong to Arbitrum network
     * @param {Array} data - All transactions
     * @returns {Array} Arbitrum transactions with their indices
     */
    filterArbitrumTransactions(data) {
        const arbitrumTransactions = [];

        data.forEach((transaction, index) => {
            const networkTitle = this.getNetworkTitle(transaction);
            const networkId = transaction.network_id;

            // Check by network title or network ID
            if ((networkTitle && (
                networkTitle.toLowerCase().includes('arbitrum') ||
                networkTitle.toLowerCase().includes('arb')
            )) || networkId === 155 || networkId === '155') { // Arbitrum network_id is 155
                arbitrumTransactions.push({
                    ...transaction,
                    _originalIndex: index
                });
            }
        });

        return arbitrumTransactions;
    }

    /**
     * Get network title from transaction object
     * @param {Object} transaction - Transaction object
     * @returns {string|null} Network title
     */
    getNetworkTitle(transaction) {
        const networkFields = [
            'network-title', 'network_title', 'Network-Title', 'Network_Title',
            'network', 'Network', 'network_id', 'networkId'
        ];

        for (const field of networkFields) {
            if (transaction[field] && typeof transaction[field] === 'string') {
                return transaction[field].trim();
            }
        }

        return null;
    }

    /**
     * Verify Arbitrum transactions and update the original data with status
     * @param {Array} originalData - Original data array
     * @param {Array} arbitrumTransactions - Filtered Arbitrum transactions
     * @returns {Array} Updated data with status column
     */
    async verifyAndUpdateTransactions(originalData, arbitrumTransactions) {
        console.log(' Verifying Arbitrum transactions...');

        // Create a copy of original data
        const updatedData = [...originalData];

        // Process each Arbitrum transaction
        for (let i = 0; i < arbitrumTransactions.length; i++) {
            const tx = arbitrumTransactions[i];
            const txHash = tx.tx_hash;

            console.log(`Verifying ${i + 1}/${arbitrumTransactions.length}: ${txHash}`);

            if (!txHash || !txHash.startsWith('0x')) {
                updatedData[tx._originalIndex].status = 'Invalid Hash';
                continue;
            }

            try {
                const result = await this.verifyTransaction(txHash);
                updatedData[tx._originalIndex].status = this.getStatusText(result);
            } catch (error) {
                updatedData[tx._originalIndex].status = 'Verification Error';
            }

            // Rate limiting
            if (i < arbitrumTransactions.length - 1) {
                await this.delay(this.requestDelay);
            }
        }

        return updatedData;
    }

    /**
     * Verify Arbitrum transactions and update unified data with status
     * @param {Array} unifiedData - Unified data array
     * @param {Array} arbitrumTransactions - Filtered Arbitrum transactions
     * @returns {Array} Updated unified data with status column
     */
    async verifyAndUpdateTransactionsUnified(unifiedData, arbitrumTransactions) {
        console.log(' Verifying Arbitrum transactions in unified mode...');

        // Create a copy of unified data
        const updatedData = [...unifiedData];

        // Process each Arbitrum transaction
        for (let i = 0; i < arbitrumTransactions.length; i++) {
            const tx = arbitrumTransactions[i];
            const txHash = tx.tx_hash;

            console.log(`Verifying ${i + 1}/${arbitrumTransactions.length}: ${txHash}`);

            if (!txHash || !txHash.startsWith('0x')) {
                updatedData[tx._originalIndex].arbitrum_status = 'Invalid Hash';
                continue;
            }

            try {
                const result = await this.verifyTransaction(txHash);
                updatedData[tx._originalIndex].arbitrum_status = this.getStatusText(result);

                // Add additional Arbitrum details
                if (result.exists) {
                    updatedData[tx._originalIndex].arbitrum_block = result.blockNumber || 'N/A';
                    updatedData[tx._originalIndex].arbitrum_gas_used = result.gasUsed || 'N/A';
                    updatedData[tx._originalIndex].arbitrum_gas_price = result.gasPrice || 'N/A';
                }
            } catch (error) {
                updatedData[tx._originalIndex].arbitrum_status = 'Verification Error';
            }

            // Rate limiting
            if (i < arbitrumTransactions.length - 1) {
                await this.delay(this.requestDelay);
            }
        }

        return updatedData;
    }

    /**
     * Verify a single Arbitrum transaction using Arbiscan API
     * @param {string} txHash - Transaction hash
     * @returns {Object} Verification result
     */
    async verifyTransaction(txHash) {
        console.log(`Verifying Arbitrum transaction: ${txHash}`);

        try {
            // First, try to get transaction receipt for detailed info
            const receiptParams = {
                chainid: this.chainId, // 42161 for Arbitrum One
                module: 'proxy',
                action: 'eth_getTransactionReceipt',
                txhash: txHash,
                apikey: this.apiKey
            };

            const receiptResponse = await axios.get(this.apiUrl, { params: receiptParams });

            if (receiptResponse.data && receiptResponse.data.result) {
                const receipt = receiptResponse.data.result;

                // Check if transaction exists
                if (!receipt) {
                    return {
                        exists: false,
                        success: false,
                        error: 'Transaction not found'
                    };
                }

                // Parse transaction status from receipt
                const status = receipt.status;
                
                // Debug: Log the raw status value to understand the format
                console.log(`🔍 Arbitrum API raw status for ${txHash}:`, {
                    rawStatus: status,
                    statusType: typeof status,
                    statusString: String(status)
                });
                
                // Handle different possible status formats
                let isSuccess = false;
                if (status === '0x1' || status === 1 || status === '1' || status === true) {
                    isSuccess = true;
                } else if (status === '0x0' || status === 0 || status === '0' || status === false) {
                    isSuccess = false;
                } else {
                    console.log(`⚠️ Unknown Arbitrum status format: ${status} (${typeof status})`);
                    // Default to checking if status is truthy but not null/undefined
                    isSuccess = Boolean(status);
                }

                console.log(`✅ Arbitrum transaction found:`, {
                    hash: txHash,
                    rawStatus: status,
                    interpreted: isSuccess ? 'Success' : 'Failed'
                });

                return {
                    exists: true,
                    success: isSuccess,
                    transactionStatus: isSuccess ? 'Success' : 'Failed',
                    txHash: txHash
                };
            }

            // Fallback to transaction status API
            const statusParams = {
                chainid: this.chainId, // 42161 for Arbitrum One
                module: 'transaction',
                action: 'gettxreceiptstatus',
                txhash: txHash,
                apikey: this.apiKey
            };

            const statusResponse = await axios.get(this.apiUrl, { params: statusParams });

            if (statusResponse.data && statusResponse.data.status === '1') {
                const transactionStatus = statusResponse.data.result.status;
                const isSuccess = transactionStatus === '1';

                console.log(` Arbitrum transaction found via fallback API:`, {
                    hash: txHash,
                    status: isSuccess ? 'Success' : 'Failed'
                });

                return {
                    exists: true,
                    success: isSuccess,
                    transactionStatus: isSuccess ? 'Success' : 'Failed',
                    receiptStatus: transactionStatus,
                    txHash: txHash,
                    api: 'Arbiscan Fallback API'
                };
            } else {
                return {
                    exists: false,
                    success: false,
                    error: statusResponse.data?.message || 'Unknown error'
                };
            }
        } catch (error) {
            console.error(` Arbiscan API error for transaction ${txHash}:`, error.message);
            return {
                exists: false,
                success: false,
                error: `API Error: ${error.message}`
            };
        }
    }

    /**
     * Convert verification result to human-readable status
     * @param {Object} result - Verification result
     * @returns {string} Status text
     */
    getStatusText(result) {
        if (!result.exists) {
            return 'Transaction Not Found';
        }

        if (result.error) {
            return `Verification Error: ${result.error}`;
        }

        // Use the transactionStatus if available, otherwise determine from success flag
        if (result.transactionStatus) {
            return result.transactionStatus;
        }

        if (result.success === true) {
            return 'Success';
        } else if (result.success === false) {
            return result.errDescription ? `Failed: ${result.errDescription}` : 'Failed';
        }

        return 'Unknown Status';
    }

    /**
     * Save updated data to file
     * @param {Array} data - Updated data
     * @param {string} originalName - Original filename
     * @returns {string} Output file path
     */
    saveUpdatedFile(data, originalName) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const baseName = path.parse(originalName).name;
        const ext = path.parse(originalName).ext;
        const outputName = `${baseName}_arbitrum_verified_${timestamp}${ext}`;

        // Save to project root/verified directory
        const projectRoot = path.join(__dirname, '../../../');
        const verifiedDir = path.join(projectRoot, 'verified');
        const outputPath = path.join(verifiedDir, outputName);

        console.log(` Creating verified directory: ${verifiedDir}`);

        // Ensure verified directory exists
        if (!fs.existsSync(verifiedDir)) {
            fs.mkdirSync(verifiedDir, { recursive: true });
            console.log(` Created verified directory`);
        }

        console.log(` Saving Arbitrum verified file to: ${outputPath}`);

        if (ext.toLowerCase() === '.json') {
            fs.writeFileSync(outputPath, JSON.stringify(data, null, 2));
        } else {
            // Convert back to Excel
            const worksheet = XLSX.utils.json_to_sheet(data);
            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, worksheet, 'Arbitrum Verified Transactions');
            XLSX.writeFile(workbook, outputPath);
        }

        console.log(` Saved Arbitrum verified file: ${outputPath}`);
        console.log(` File exists: ${fs.existsSync(outputPath)}`);

        return outputPath;
    }

    /**
     * Utility function to add delay
     * @param {number} ms - Milliseconds to delay
     */
    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

module.exports = ArbitrumService;
