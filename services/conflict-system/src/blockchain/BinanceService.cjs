const axios = require('axios');
const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');
const { verifyWithRetry, buildUnifiedVerificationResult } = require('./verificationRetry.cjs');
const {
    parseExplorerReceiptResponse,
    receiptToVerificationResult,
    rateLimitedResult,
    explorerErrorResult,
} = require('./explorerResponse.cjs');

class BinanceService {
    constructor() {
        this.apiUrl = 'https://api.etherscan.io/v2/api';
        this.apiKey = process.env.ETH_SCAN_API_KEY || '';
        this.chainId = 56; // BSC Mainnet (was 97 for testnet)
        this.networkId = 4;
        this.networkTitle = 'Binance';
        this.requestDelay = Number(process.env.CONFLICT_BSC_REQUEST_DELAY_MS || 250);
    }

    /**
     * Process uploaded file: find Binance Smart Chain transactions, verify them, add status column
     * @param {string} filePath - Path to uploaded file
     * @param {string} originalName - Original filename
     * @returns {Object} Result with processed file path and summary
     */
    async processFile(filePath, originalName) {
        console.log('🔍 Processing file for Binance Smart Chain transactions...');
        
        try {
            // Parse the uploaded file
            const data = this.parseFile(filePath, originalName);
            
            // Find Binance Smart Chain transactions
            const binanceTransactions = this.filterBinanceTransactions(data);
            console.log(`📊 Found ${binanceTransactions.length} Binance Smart Chain transactions`);
            
            if (binanceTransactions.length === 0) {
                return {
                    success: false,
                    message: 'No Binance Smart Chain transactions found in the uploaded file',
                    binanceCount: 0
                };
            }
            
            // Verify each Binance Smart Chain transaction
            const verifiedData = await this.verifyAndUpdateTransactions(data, binanceTransactions);
            
            // Save the updated file
            const outputPath = this.saveUpdatedFile(verifiedData, originalName);
            
            return {
                success: true,
                message: `Successfully processed ${binanceTransactions.length} Binance Smart Chain transactions`,
                binanceCount: binanceTransactions.length,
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
     * @param {Array} transactions - Array of Binance Smart Chain transactions to process
     * @returns {Array} Array of verification results
     */
    async processTransactionsUnified(transactions) {
        console.log(`🔍 Processing ${transactions.length} Binance Smart Chain transactions...`);
        
        const results = [];
        
        for (const transaction of transactions) {
            try {
                const txHash = transaction.tx_hash || transaction.txHash || transaction['Transaction Hash'];
                console.log(`🔍 Processing Binance transaction: ${txHash}`);
                
                if (!txHash) {
                    console.log(`❌ No transaction hash found for Binance transaction`);
                    results.push({
                        originalTransaction: transaction,
                        txHash: 'N/A',
                        exists: false,
                        transactionStatus: 'No Hash Provided',
                        success: false
                    });
                    continue;
                }
                
                console.log(`🔍 Verifying Binance transaction: ${txHash}`);
                const verificationResult = await verifyWithRetry(
                    () => this.verifyTransaction(txHash),
                    txHash,
                );
                console.log(`📊 Binance verification result for ${txHash}:`, verificationResult);
                
                results.push(buildUnifiedVerificationResult(transaction, txHash, verificationResult));
                
                // Add delay to stay under explorer rate limits (~30/sec free tier)
                await new Promise(resolve => setTimeout(resolve, this.requestDelay));
                
            } catch (error) {
                console.error(`❌ Error processing transaction:`, error.message);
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
     * Process file with unified data approach: verify Binance Smart Chain transactions and update the unified dataset
     * @param {string} filePath - Path to uploaded file
     * @param {string} originalName - Original filename
     * @param {Array} unifiedData - Unified dataset to update
     * @returns {Object} Result with processed data and summary
     */
    async processFileUnified(filePath, originalName, unifiedData) {
        console.log('🔍 Processing Binance Smart Chain transactions in unified mode...');
        
        try {
            // Find Binance Smart Chain transactions in the unified data
            const binanceTransactions = this.filterBinanceTransactions(unifiedData);
            console.log(`📊 Found ${binanceTransactions.length} Binance Smart Chain transactions`);
            
            if (binanceTransactions.length === 0) {
                return {
                    success: false,
                    message: 'No Binance Smart Chain transactions found',
                    binanceCount: 0,
                    processedData: unifiedData
                };
            }
            
            // Verify each Binance Smart Chain transaction and update unified data
            const updatedData = await this.verifyAndUpdateTransactionsUnified(unifiedData, binanceTransactions);
            
            return {
                success: true,
                message: `Successfully processed ${binanceTransactions.length} Binance Smart Chain transactions`,
                binanceCount: binanceTransactions.length,
                processedData: updatedData
            };
            
        } catch (error) {
            console.error('❌ Error processing Binance Smart Chain transactions:', error.message);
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
     * Filter transactions that belong to Binance Smart Chain network
     * @param {Array} data - All transactions
     * @returns {Array} Binance Smart Chain transactions with their indices
     */
    filterBinanceTransactions(data) {
        const binanceTransactions = [];
        
        data.forEach((transaction, index) => {
            const networkTitle = this.getNetworkTitle(transaction);
            const networkId = this.getNetworkId(transaction);
            
            // Check for network ID = 4 or network title = "Binance"
            if ((networkId && networkId === 4) || 
                (networkTitle && networkTitle.toLowerCase().includes('binance'))) {
                binanceTransactions.push({
                    ...transaction,
                    _originalIndex: index
                });
            }
        });
        
        return binanceTransactions;
    }

    /**
     * Get network title from transaction object
     * @param {Object} transaction - Transaction object
     * @returns {string|null} Network title
     */
    getNetworkTitle(transaction) {
        const networkFields = [
            'network-title', 'network_title', 'Network-Title', 'Network_Title',
            'network', 'Network'
        ];
        
        for (const field of networkFields) {
            if (transaction[field] && typeof transaction[field] === 'string') {
                return transaction[field].trim();
            }
        }
        
        return null;
    }

    /**
     * Get network ID from transaction object
     * @param {Object} transaction - Transaction object
     * @returns {number|null} Network ID
     */
    getNetworkId(transaction) {
        const networkIdFields = [
            'network_id', 'networkId', 'network-id', 'Network_ID', 'Network-ID'
        ];
        
        for (const field of networkIdFields) {
            if (transaction[field] !== undefined && transaction[field] !== null) {
                const id = parseInt(transaction[field]);
                if (!isNaN(id)) {
                    return id;
                }
            }
        }
        
        return null;
    }

    /**
     * Verify Binance Smart Chain transactions and update the original data with status
     * @param {Array} originalData - Original data array
     * @param {Array} binanceTransactions - Filtered Binance Smart Chain transactions
     * @returns {Array} Updated data with status column
     */
    async verifyAndUpdateTransactions(originalData, binanceTransactions) {
        console.log('⏳ Verifying Binance Smart Chain transactions...');
        
        // Create a copy of original data
        const updatedData = [...originalData];
        
        // Process each Binance Smart Chain transaction
        for (let i = 0; i < binanceTransactions.length; i++) {
            const tx = binanceTransactions[i];
            const txHash = tx.tx_hash;
            
            console.log(`Verifying ${i + 1}/${binanceTransactions.length}: ${txHash}`);
            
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
            if (i < binanceTransactions.length - 1) {
                await this.delay(200);
            }
        }
        
        return updatedData;
    }

    /**
     * Verify Binance Smart Chain transactions and update unified data with status
     * @param {Array} unifiedData - Unified data array
     * @param {Array} binanceTransactions - Filtered Binance Smart Chain transactions
     * @returns {Array} Updated unified data with status column
     */
    async verifyAndUpdateTransactionsUnified(unifiedData, binanceTransactions) {
        console.log('⏳ Verifying Binance Smart Chain transactions in unified mode...');
        
        // Create a copy of unified data
        const updatedData = [...unifiedData];
        
        // Process each Binance Smart Chain transaction
        for (let i = 0; i < binanceTransactions.length; i++) {
            const tx = binanceTransactions[i];
            const txHash = tx.tx_hash;
            
            console.log(`Verifying ${i + 1}/${binanceTransactions.length}: ${txHash}`);
            
            if (!txHash || !txHash.startsWith('0x')) {
                updatedData[tx._originalIndex].binance_status = 'Invalid Hash';
                continue;
            }
            
            try {
                const result = await this.verifyTransaction(txHash);
                updatedData[tx._originalIndex].binance_status = this.getStatusText(result);
                
                // Add additional Binance Smart Chain details
                if (result.exists) {
                    updatedData[tx._originalIndex].binance_block = result.blockNumber || 'N/A';
                    updatedData[tx._originalIndex].binance_gas_used = result.gasUsed || 'N/A';
                    updatedData[tx._originalIndex].binance_gas_price = result.gasPrice || 'N/A';
                }
            } catch (error) {
                updatedData[tx._originalIndex].binance_status = 'Verification Error';
            }
            
            // Rate limiting
            if (i < binanceTransactions.length - 1) {
                await this.delay(200);
            }
        }
        
        return updatedData;
    }

    /**
     * Verify Ethereum transactions and update unified data with status
     * @param {Array} unifiedData - Unified data array
     * @param {Array} ethereumTransactions - Filtered Ethereum transactions
     * @returns {Array} Updated unified data with status column
     */
    async verifyAndUpdateTransactionsUnified(unifiedData, ethereumTransactions) {
        console.log('⏳ Verifying Ethereum transactions in unified mode...');
        
        // Create a copy of unified data
        const updatedData = [...unifiedData];
        
        // Process each Ethereum transaction
        for (let i = 0; i < ethereumTransactions.length; i++) {
            const tx = ethereumTransactions[i];
            const txHash = tx.tx_hash;
            
            console.log(`Verifying ${i + 1}/${ethereumTransactions.length}: ${txHash}`);
            
            if (!txHash || !txHash.startsWith('0x')) {
                updatedData[tx._originalIndex].ethereum_status = 'Invalid Hash';
                continue;
            }
            
            try {
                const result = await this.verifyTransaction(txHash);
                updatedData[tx._originalIndex].ethereum_status = this.getStatusText(result);
                
                // Add additional Ethereum details
                if (result.exists) {
                    updatedData[tx._originalIndex].ethereum_block = result.blockNumber || 'N/A';
                    updatedData[tx._originalIndex].ethereum_gas_used = result.gasUsed || 'N/A';
                    updatedData[tx._originalIndex].ethereum_gas_price = result.gasPrice || 'N/A';
                }
            } catch (error) {
                updatedData[tx._originalIndex].ethereum_status = 'Verification Error';
            }
            
            // Rate limiting
            if (i < ethereumTransactions.length - 1) {
                await this.delay(200);
            }
        }
        
        return updatedData;
    }

    /**
     * Verify a single Binance Smart Chain transaction
     * @param {string} txHash - Transaction hash
     * @returns {Object} Verification result
     */
    async verifyTransaction(txHash) {
        try {
            console.log(`🔍 BinanceService: Verifying transaction ${txHash}`);
            console.log(`🔍 BinanceService: Using chainid=${this.chainId}, apiUrl=${this.apiUrl}`);
            
            // First, try to get transaction receipt for more detailed info
            const receiptParams = {
                chainid: this.chainId,
                module: 'proxy',
                action: 'eth_getTransactionReceipt',
                txhash: txHash,
                apikey: this.apiKey
            };

            console.log(`🔍 BinanceService: API params:`, { ...receiptParams, apikey: '[REDACTED]' });
            const receiptResponse = await axios.get(this.apiUrl, { params: receiptParams });
            console.log(`🔍 BinanceService: API response:`, receiptResponse.data);

            const parsed = parseExplorerReceiptResponse(receiptResponse.data);
            if (parsed.kind === 'rate_limited') {
                return rateLimitedResult(parsed.error, txHash);
            }
            if (parsed.kind === 'not_found') {
                return {
                    exists: false,
                    success: false,
                    definitiveNotFound: true,
                    error: 'Transaction not found',
                    txHash,
                };
            }
            if (parsed.kind === 'receipt') {
                return receiptToVerificationResult(parsed.receipt, txHash);
            }
            if (parsed.kind === 'error') {
                // Fall through to status API for some NOTOK cases; still mark retryable
                console.warn(`⚠️ BinanceService receipt inconclusive for ${txHash}: ${parsed.error}`);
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
            const statusParsed = parseExplorerReceiptResponse(statusResponse.data);
            if (statusParsed.kind === 'rate_limited') {
                return rateLimitedResult(statusParsed.error, txHash);
            }
            
            if (statusResponse.data && statusResponse.data.status === '1' && statusResponse.data.result) {
                // New API format: result.status "1" = success, anything else = failed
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
                statusResponse.data?.result || statusResponse.data?.message || parsed.error || 'Unknown error',
                txHash,
            );
        } catch (error) {
            const msg = error?.message || String(error);
            if (/429|rate limit/i.test(msg)) {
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

module.exports = BinanceService;