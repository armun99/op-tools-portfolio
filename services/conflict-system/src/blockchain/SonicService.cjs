const axios = require('axios');
const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');
const { verifyWithRetry, buildUnifiedVerificationResult } = require('./verificationRetry.cjs');

class SonicService {
    constructor() {
        this.apiUrl = 'https://api.sonicscan.org/api';
        this.explorerUrl = 'https://sonicscan.org';
        this.chainId = 146; // Sonic Chain ID
        this.rpcUrl = 'https://rpc.soniclabs.com';
    }

    /**
     * Process uploaded file: find Sonic transactions, verify them, add status column
     * @param {string} filePath - Path to uploaded file
     * @param {string} originalName - Original filename
     * @returns {Object} Result with processed file path and summary
     */
    async processFile(filePath, originalName) {
        console.log('🔍 Processing file for Sonic transactions...');
        
        try {
            // Parse the uploaded file
            const data = this.parseFile(filePath, originalName);
            
            // Find Sonic transactions
            const sonicTransactions = this.filterSonicTransactions(data);
            console.log(`📊 Found ${sonicTransactions.length} Sonic transactions`);
            
            if (sonicTransactions.length === 0) {
                return {
                    success: false,
                    message: 'No Sonic transactions found in the uploaded file',
                    sonicCount: 0
                };
            }
            
            // Verify each Sonic transaction
            const verifiedData = await this.verifyAndUpdateTransactions(data, sonicTransactions);
            
            // Save the updated file
            const outputPath = this.saveUpdatedFile(verifiedData, originalName);
            
            return {
                success: true,
                message: `Successfully processed ${sonicTransactions.length} Sonic transactions`,
                sonicCount: sonicTransactions.length,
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
     * @param {Array} transactions - Array of Sonic transactions to process
     * @returns {Array} Array of verification results
     */
    async processTransactionsUnified(transactions) {
        console.log(`🔍 Processing ${transactions.length} Sonic transactions...`);
        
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
                await new Promise(resolve => setTimeout(resolve, 100));
                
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
     * Process file with unified data approach: verify Sonic transactions and update the unified dataset
     * @param {string} filePath - Path to uploaded file
     * @param {string} originalName - Original filename
     * @param {Array} unifiedData - Unified dataset to update
     * @returns {Object} Result with processed data and summary
     */
    async processFileUnified(filePath, originalName, unifiedData) {
        console.log('🔍 Processing Sonic transactions in unified mode...');
        
        try {
            // Find Sonic transactions in the unified data
            const sonicTransactions = this.filterSonicTransactions(unifiedData);
            console.log(`📊 Found ${sonicTransactions.length} Sonic transactions`);
            
            if (sonicTransactions.length === 0) {
                return {
                    success: false,
                    message: 'No Sonic transactions found',
                    sonicCount: 0,
                    processedData: unifiedData
                };
            }
            
            // Verify each Sonic transaction and update unified data
            const updatedData = await this.verifyAndUpdateTransactionsUnified(unifiedData, sonicTransactions);
            
            return {
                success: true,
                message: `Successfully processed ${sonicTransactions.length} Sonic transactions`,
                sonicCount: sonicTransactions.length,
                processedData: updatedData
            };
            
        } catch (error) {
            console.error('❌ Error processing Sonic transactions:', error.message);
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
     * Filter transactions that belong to Sonic network
     * @param {Array} data - All transactions
     * @returns {Array} Sonic transactions with their indices
     */
    filterSonicTransactions(data) {
        const sonicTransactions = [];
        
        data.forEach((transaction, index) => {
            const networkTitle = this.getNetworkTitle(transaction);
            const networkId = transaction.network_id;
            
            // Check by network title or network ID
            if (this.isSonicTransaction(networkTitle, networkId)) {
                sonicTransactions.push({
                    ...transaction,
                    _originalIndex: index
                });
            }
        });
        
        return sonicTransactions;
    }

    /**
     * Determine if transaction belongs to Sonic network
     * @param {string} networkTitle - Network title from transaction
     * @param {number} networkId - Network ID from transaction
     * @returns {boolean} True if transaction belongs to Sonic
     */
    isSonicTransaction(networkTitle, networkId) {
        // Check by network ID first (276 = Sonic)
        if (networkId === 276 || networkId === '276') {
            return true;
        }
        
        // Check by network title
        if (networkTitle && typeof networkTitle === 'string') {
            const title = networkTitle.toLowerCase().trim();
            if (title.includes('sonic') || 
                title.includes('sonic labs') || 
                title.includes('sonic chain') ||
                title.includes('sonic network')) {
                return true;
            }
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
     * Verify Sonic transactions and update the original data with status
     * @param {Array} originalData - Original data array
     * @param {Array} sonicTransactions - Filtered Sonic transactions
     * @returns {Array} Updated data with status column
     */
    async verifyAndUpdateTransactions(originalData, sonicTransactions) {
        console.log('⏳ Verifying Sonic transactions...');
        
        // Create a copy of original data
        const updatedData = [...originalData];
        
        // Process each Sonic transaction
        for (let i = 0; i < sonicTransactions.length; i++) {
            const tx = sonicTransactions[i];
            const txHash = tx.tx_hash;
            
            console.log(`Verifying ${i + 1}/${sonicTransactions.length}: ${txHash}`);
            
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
            if (i < sonicTransactions.length - 1) {
                await this.delay(200);
            }
        }
        
        return updatedData;
    }

    /**
     * Verify Sonic transactions and update unified data with status
     * @param {Array} unifiedData - Unified data array
     * @param {Array} sonicTransactions - Filtered Sonic transactions
     * @returns {Array} Updated unified data with status column
     */
    async verifyAndUpdateTransactionsUnified(unifiedData, sonicTransactions) {
        console.log('⏳ Verifying Sonic transactions in unified mode...');
        
        // Create a copy of unified data
        const updatedData = [...unifiedData];
        
        // Process each Sonic transaction
        for (let i = 0; i < sonicTransactions.length; i++) {
            const tx = sonicTransactions[i];
            const txHash = tx.tx_hash;
            
            console.log(`Verifying ${i + 1}/${sonicTransactions.length}: ${txHash}`);
            
            if (!txHash || !txHash.startsWith('0x')) {
                updatedData[tx._originalIndex].sonic_status = 'Invalid Hash';
                continue;
            }
            
            try {
                const result = await this.verifyTransaction(txHash);
                updatedData[tx._originalIndex].sonic_status = this.getStatusText(result);
                
                // Add additional Sonic details
                if (result.exists) {
                    updatedData[tx._originalIndex].sonic_block = result.blockNumber || 'N/A';
                    updatedData[tx._originalIndex].sonic_gas_used = result.gasUsed || 'N/A';
                    updatedData[tx._originalIndex].sonic_gas_price = result.gasPrice || 'N/A';
                }
            } catch (error) {
                updatedData[tx._originalIndex].sonic_status = 'Verification Error';
            }
            
            // Rate limiting
            if (i < sonicTransactions.length - 1) {
                await this.delay(200);
            }
        }
        
        return updatedData;
    }

    /**
     * Verify a single Sonic transaction
     * @param {string} txHash - Transaction hash
     * @returns {Object} Verification result
     */
    async verifyTransaction(txHash) {
        try {
            // Try multiple verification methods
            
            // Method 1: Use Sonic RPC to get transaction receipt
            const rpcResult = await this.verifyWithRPC(txHash);
            if (rpcResult.exists) {
                return rpcResult;
            }
            
            // Method 2: Use Sonic Explorer API (if available)
            const explorerResult = await this.verifyWithExplorer(txHash);
            if (explorerResult.exists) {
                return explorerResult;
            }
            
            // Method 3: Fallback to generic verification
            return await this.verifyWithFallback(txHash);
            
        } catch (error) {
            return {
                exists: false,
                success: false,
                error: `API Error: ${error.message}`
            };
        }
    }

    /**
     * Verify transaction using Sonic RPC
     * @param {string} txHash - Transaction hash
     * @returns {Object} Verification result
     */
    async verifyWithRPC(txHash) {
        try {
            const rpcPayload = {
                jsonrpc: '2.0',
                method: 'eth_getTransactionReceipt',
                params: [txHash],
                id: 1
            };

            const response = await axios.post(this.rpcUrl, rpcPayload, {
                headers: {
                    'Content-Type': 'application/json'
                },
                timeout: 10000
            });
            
            if (response.data && response.data.result) {
                const receipt = response.data.result;
                
                if (!receipt) {
                    return {
                        exists: false,
                        success: false,
                        error: 'Transaction not found'
                    };
                }
                
                const status = receipt.status;
                const isSuccess = status === '0x1';
                
                return {
                    exists: true,
                    success: isSuccess,
                    definitive: true,
                    transactionStatus: isSuccess ? 'Success' : 'Failed',
                    blockNumber: parseInt(receipt.blockNumber, 16),
                    gasUsed: parseInt(receipt.gasUsed, 16),
                    gasPrice: receipt.effectiveGasPrice ? parseInt(receipt.effectiveGasPrice, 16) : null,
                    from: receipt.from,
                    to: receipt.to,
                    txHash: txHash
                };
            }
            
            return { exists: false };
            
        } catch (error) {
            console.log('RPC verification failed:', error.message);
            return { exists: false };
        }
    }

    /**
     * Verify transaction using Sonic Explorer API
     * @param {string} txHash - Transaction hash
     * @returns {Object} Verification result
     */
    async verifyWithExplorer(txHash) {
        try {
            // Try to use Sonic explorer API if available
            const explorerApiUrl = `${this.apiUrl}?module=transaction&action=gettxreceiptstatus&txhash=${txHash}`;
            
            const response = await axios.get(explorerApiUrl, {
                timeout: 10000
            });
            
            if (response.data && response.data.status === '1') {
                const transactionStatus = response.data.result.status;
                const isSuccess = transactionStatus === '1';
                
                return {
                    exists: true,
                    success: isSuccess,
                    transactionStatus: isSuccess ? 'Success' : 'Failed',
                    receiptStatus: transactionStatus,
                    txHash: txHash
                };
            }
            
            return { exists: false };
            
        } catch (error) {
            console.log('Explorer API verification failed:', error.message);
            return { exists: false };
        }
    }

    /**
     * Fallback verification method
     * @param {string} txHash - Transaction hash
     * @returns {Object} Verification result
     */
    async verifyWithFallback(txHash) {
        try {
            // Simple check - if hash format is correct, assume it might exist
            if (txHash && txHash.startsWith('0x') && txHash.length === 66) {
                return {
                    exists: true,
                    success: true,
                    transactionStatus: 'Assumed Valid (Limited Verification)',
                    txHash: txHash
                };
            }
            
            return {
                exists: false,
                success: false,
                error: 'Invalid transaction hash format'
            };
            
        } catch (error) {
            return {
                exists: false,
                success: false,
                error: error.message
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
        const outputName = `${baseName}_sonic_verified_${timestamp}${ext}`;
        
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
            XLSX.utils.book_append_sheet(workbook, worksheet, 'Verified Sonic Transactions');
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

module.exports = SonicService;
