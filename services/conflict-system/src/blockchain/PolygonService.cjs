const axios = require('axios');
const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');
const { verifyWithRetry, buildUnifiedVerificationResult } = require('./verificationRetry.cjs');
const { verificationFromReceiptApi, rateLimitedResult, explorerErrorResult } = require('./explorerResponse.cjs');

class PolygonService {
    constructor() {
        this.apiUrl = 'https://api.etherscan.io/v2/api';
        this.apiKey = process.env.ETH_SCAN_API_KEY || '';
        this.chainId = 137; // Polygon Mainnet chain ID
        this.requestDelay = 150; // Delay between requests to respect rate limits
    }

    /**
     * Process uploaded file: find Polygon transactions, verify them, add status column
     * @param {string} filePath - Path to uploaded file
     * @param {string} originalName - Original filename
     * @returns {Object} Result with processed file path and summary
     */
    async processFile(filePath, originalName) {
        console.log('🔍 Processing file for Polygon transactions...');

        try {
            // Parse the uploaded file
            const data = this.parseFile(filePath, originalName);

            // Find Polygon transactions
            const polygonTransactions = this.filterPolygonTransactions(data);
            console.log(`📊 Found ${polygonTransactions.length} Polygon transactions`);

            if (polygonTransactions.length === 0) {
                return {
                    success: false,
                    message: 'No Polygon transactions found in the uploaded file',
                    polygonCount: 0
                };
            }

            // Verify each Polygon transaction
            const verifiedData = await this.verifyAndUpdateTransactions(data, polygonTransactions);

            // Save the updated file
            const outputPath = this.saveUpdatedFile(verifiedData, originalName);

            return {
                success: true,
                message: `Successfully processed ${polygonTransactions.length} Polygon transactions`,
                polygonCount: polygonTransactions.length,
                outputPath: outputPath,
                filename: path.basename(outputPath)
            };

        } catch (error) {
            console.error('❌ Error processing file:', error.message);
            throw error;
        }
    }

    /**
     * Process transactions with unified approach
     * @param {Array} transactions - Array of Polygon transactions to process
     * @returns {Array} Array of verification results
     */
    async processTransactionsUnified(transactions) {
        console.log(`🔍 Processing ${transactions.length} Polygon transactions...`);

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
                console.error('❌ Error processing Polygon transaction:', error.message);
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
     * Process file with unified data approach: verify Polygon transactions and update the unified dataset
     * @param {string} filePath - Path to uploaded file
     * @param {string} originalName - Original filename
     * @param {Array} unifiedData - Unified dataset to update
     * @returns {Object} Result with processed data and summary
     */
    async processFileUnified(filePath, originalName, unifiedData) {
        console.log('🔍 Processing Polygon transactions in unified mode...');

        try {
            // Find Polygon transactions in the unified data
            const polygonTransactions = this.filterPolygonTransactions(unifiedData);
            console.log(`📊 Found ${polygonTransactions.length} Polygon transactions`);

            if (polygonTransactions.length === 0) {
                return {
                    success: false,
                    message: 'No Polygon transactions found',
                    polygonCount: 0,
                    processedData: unifiedData
                };
            }

            // Verify each Polygon transaction and update unified data
            const updatedData = await this.verifyAndUpdateTransactionsUnified(unifiedData, polygonTransactions);

            return {
                success: true,
                message: `Successfully processed ${polygonTransactions.length} Polygon transactions`,
                polygonCount: polygonTransactions.length,
                processedData: updatedData
            };

        } catch (error) {
            console.error('❌ Error processing Polygon transactions:', error.message);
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
     * Filter transactions that belong to Polygon network
     * @param {Array} data - All transactions
     * @returns {Array} Polygon transactions with their indices
     */
    filterPolygonTransactions(data) {
        const polygonTransactions = [];

        data.forEach((transaction, index) => {
            const networkTitle = this.getNetworkTitle(transaction);
            const networkId = transaction.network_id;

            // Check by network title or network ID
            if (this.isPolygonTransaction(networkTitle, networkId)) {
                polygonTransactions.push({
                    ...transaction,
                    _originalIndex: index
                });
            }
        });

        return polygonTransactions;
    }

    /**
     * Determine if transaction belongs to Polygon network
     * @param {string} networkTitle - Network title from transaction
     * @param {number} networkId - Network ID from transaction
     * @returns {boolean} True if transaction belongs to Polygon
     */
    isPolygonTransaction(networkTitle, networkId) {
        // Check by network title
        if (networkTitle && typeof networkTitle === 'string') {
            const title = networkTitle.toLowerCase().trim();
            if (title.includes('polygon') || 
                title.includes('matic') || 
                title.includes('poly') ||
                title === 'polygon mainnet' ||
                title === 'matic network') {
                return true;
            }
        }

        // Check by network ID (if your system uses specific IDs for networks)
        // You might need to adjust this based on your data structure
        if (networkId === 137 || networkId === 'polygon' || networkId === 'matic') {
            return true;
        }

        return false;
    }

    /**
     * Get network title from transaction object
     * @param {Object} transaction - Transaction object
     * @returns {string|null} Network title
     */
    getNetworkTitle(transaction) {
        const networkFields = [
            'network-title', 'network_title', 'Network-Title', 'Network_Title',
            'network', 'Network', 'network_id', 'networkId', 'networkName', 'network_name'
        ];

        for (const field of networkFields) {
            if (transaction[field] && typeof transaction[field] === 'string') {
                return transaction[field].trim();
            }
        }

        return null;
    }

    /**
     * Verify Polygon transactions and update the original data with status
     * @param {Array} originalData - Original data array
     * @param {Array} polygonTransactions - Filtered Polygon transactions
     * @returns {Array} Updated data with status column
     */
    async verifyAndUpdateTransactions(originalData, polygonTransactions) {
        console.log('⏳ Verifying Polygon transactions...');

        // Create a copy of original data
        const updatedData = [...originalData];

        // Process each Polygon transaction
        for (let i = 0; i < polygonTransactions.length; i++) {
            const tx = polygonTransactions[i];
            const txHash = tx.tx_hash;

            console.log(`Verifying ${i + 1}/${polygonTransactions.length}: ${txHash}`);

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
            if (i < polygonTransactions.length - 1) {
                await this.delay(this.requestDelay);
            }
        }

        return updatedData;
    }

    /**
     * Verify Polygon transactions and update unified data with status
     * @param {Array} unifiedData - Unified data array
     * @param {Array} polygonTransactions - Filtered Polygon transactions
     * @returns {Array} Updated unified data with status column
     */
    async verifyAndUpdateTransactionsUnified(unifiedData, polygonTransactions) {
        console.log('⏳ Verifying Polygon transactions in unified mode...');

        // Create a copy of unified data
        const updatedData = [...unifiedData];

        // Process each Polygon transaction
        for (let i = 0; i < polygonTransactions.length; i++) {
            const tx = polygonTransactions[i];
            const txHash = tx.tx_hash;

            console.log(`Verifying ${i + 1}/${polygonTransactions.length}: ${txHash}`);

            if (!txHash || !txHash.startsWith('0x')) {
                updatedData[tx._originalIndex].polygon_status = 'Invalid Hash';
                continue;
            }

            try {
                const result = await this.verifyTransaction(txHash);
                updatedData[tx._originalIndex].polygon_status = this.getStatusText(result);

                // Add additional Polygon details
                if (result.exists) {
                    updatedData[tx._originalIndex].polygon_block = result.blockNumber || 'N/A';
                    updatedData[tx._originalIndex].polygon_gas_used = result.gasUsed || 'N/A';
                    updatedData[tx._originalIndex].polygon_gas_price = result.gasPrice || 'N/A';
                }
            } catch (error) {
                updatedData[tx._originalIndex].polygon_status = 'Verification Error';
            }

            // Rate limiting
            if (i < polygonTransactions.length - 1) {
                await this.delay(this.requestDelay);
            }
        }

        return updatedData;
    }

    /**
     * Verify a single Polygon transaction
     * @param {string} txHash - Transaction hash
     * @returns {Object} Verification result
     */
    async verifyTransaction(txHash) {
        try {
            // Use Etherscan V2 API with Polygon chainId to get transaction receipt
            const params = {
                chainid: this.chainId,
                module: 'proxy',
                action: 'eth_getTransactionReceipt',
                txhash: txHash,
                apikey: this.apiKey
            };

            const response = await axios.get(this.apiUrl, { params });

            const fromReceipt = verificationFromReceiptApi(response.data, txHash);
            if (fromReceipt.rateLimited || fromReceipt.definitive || fromReceipt.definitiveNotFound) {
                return fromReceipt;
            }

            // Fallback to transaction status API
            const statusParams = {
                chainid: this.chainId,
                module: 'transaction',
                action: 'gettxreceiptstatus',
                txhash: txHash,
                apikey: this.apiKey
            };

            const statusResponse = await axios.get(this.apiUrl, { params: statusParams });
            const statusCheck = verificationFromReceiptApi(statusResponse.data, txHash);
            if (statusCheck.rateLimited) return statusCheck;

            if (statusResponse.data && statusResponse.data.status === '1' && statusResponse.data.result?.status != null) {
                const transactionStatus = statusResponse.data.result.status;
                const isSuccess = transactionStatus === '1';

                return {
                    exists: true,
                    success: isSuccess,
                    definitive: true,
                    transactionStatus: isSuccess ? 'Success' : 'Failed',
                    receiptStatus: transactionStatus,
                    txHash: txHash
                };
            }

            return explorerErrorResult(
                statusResponse.data?.result || statusResponse.data?.message || fromReceipt.error || 'Unknown error',
                txHash,
            );
        } catch (error) {
            const msg = error?.message || String(error);
            if (/429|rate limit|max calls/i.test(msg)) {
                return rateLimitedResult(`API Error: ${msg}`, txHash);
            }
            return explorerErrorResult(`API Error: ${msg}`, txHash);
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
        const outputName = `${baseName}_verified_${timestamp}${ext}`;

        // Save to project root/verified directory
        const projectRoot = path.join(__dirname, '../../../');
        const verifiedDir = path.join(projectRoot, 'verified');
        const outputPath = path.join(verifiedDir, outputName);

        console.log(`💾 Creating verified directory: ${verifiedDir}`);

        // Ensure verified directory exists
        if (!fs.existsSync(verifiedDir)) {
            fs.mkdirSync(verifiedDir, { recursive: true });
            console.log(`✅ Created verified directory`);
        }

        console.log(`💾 Saving file to: ${outputPath}`);

        if (ext.toLowerCase() === '.json') {
            fs.writeFileSync(outputPath, JSON.stringify(data, null, 2));
        } else {
            // Convert back to Excel
            const worksheet = XLSX.utils.json_to_sheet(data);
            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, worksheet, 'Verified Transactions');
            XLSX.writeFile(workbook, outputPath);
        }

        console.log(`✅ Saved verified file: ${outputPath}`);
        console.log(`📁 File exists: ${fs.existsSync(outputPath)}`);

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

module.exports = PolygonService;
