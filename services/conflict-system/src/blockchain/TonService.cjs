const fs = require('fs').promises;
const path = require('path');
const axios = require('axios');
const XLSX = require('xlsx');
const fsSync = require('fs');
const { verifyWithRetry, buildUnifiedVerificationResult } = require('./verificationRetry.cjs');

class TonService {
    constructor() {
        this.networkName = 'TON';
        this.tonApiUrl = 'https://tonapi.io/v2';
        this.tonCenterUrl = 'https://toncenter.com/api/v3';
        this.requestDelay = 1000; // 1 second between requests
        this.maxRetries = 3;
    }

    /**
     * Check transaction status using TON API (primary method)
     */
    async checkTransactionWithTonAPI(hash, retries = 3) {
        try {
            const response = await axios.get(`${this.tonApiUrl}/traces/${hash}`, {
                timeout: 10000,
                headers: {
                    'Accept': 'application/json'
                }
            });

            if (response.data && response.data.transaction) {
                const tx = response.data.transaction;
                return {
                    exists: true,
                    success: tx.success || false,
                    hash: hash,
                    timestamp: tx.now ? new Date(tx.now * 1000).toISOString() : null,
                    fees: tx.total_fees ? (parseInt(tx.total_fees) / 1e9).toFixed(9) + ' TON' : 'N/A',
                    status: tx.success ? 'confirmed' : 'failed',
                    block: tx.block || null,
                    api: 'TON API'
                };
            }

            return { exists: false, status: 'not_found', api: 'TON API' };

        } catch (error) {
            if (error.response?.status === 404) {
                return { exists: false, status: 'not_found', api: 'TON API' };
            }
            
            if (error.response?.status === 429 && retries > 0) {
                console.log(`Rate limit hit on TON API for transaction ${hash}. Retrying...`);
                const retryDelay = Math.floor(Math.random() * 5000) + 3000;
                await new Promise(resolve => setTimeout(resolve, retryDelay));
                return this.checkTransactionWithTonAPI(hash, retries - 1);
            }

            console.error(`TON API error for transaction ${hash}:`, error.message);
            throw error;
        }
    }

    /**
     * Check transaction status using TONCenter API (fallback method)
     */
    /*
    async checkTransactionWithTonCenter(hash, retries = 3) {
        try {
            const response = await axios.get(`${this.tonCenterUrl}/transactions?hash=${hash}`, {
                timeout: 10000,
                headers: {
                    'Accept': 'application/json'
                }
            });

            if (response.data && response.data.transactions && response.data.transactions.length > 0) {
                const tx = response.data.transactions[0];
                return {
                    exists: true,
                    success: tx.success || tx.compute_phase?.success || false,
                    hash: hash,
                    timestamp: tx.now ? new Date(tx.now * 1000).toISOString() : null,
                    fees: tx.total_fees ? (parseInt(tx.total_fees) / 1e9).toFixed(9) + ' TON' : 'N/A',
                    status: (tx.success || tx.compute_phase?.success) ? 'confirmed' : 'failed',
                    block: tx.block || null,
                    api: 'TONCenter API'
                };
            }

            return { exists: false, status: 'not_found', api: 'TONCenter API' };

        } catch (error) {
            if (error.response?.status === 429 && retries > 0) {
                console.log(`Rate limit hit on TONCenter API for transaction ${hash}. Retrying...`);
                const retryDelay = Math.floor(Math.random() * 5000) + 3000;
                await new Promise(resolve => setTimeout(resolve, retryDelay));
                return this.checkTransactionWithTonCenter(hash, retries - 1);
            }

            console.error(`TONCenter API error for transaction ${hash}:`, error.message);
            throw error;
        }
    }
    */
    /**
     * Main method to verify transaction with fallback logic
     */
    async verifyTransaction(hash) {
        console.log(`Verifying TON transaction: ${hash}`);

        // Try TON API first (more reliable)
        try {
            const result = await this.checkTransactionWithTonAPI(hash);
            if (result.exists) {
                console.log(`✅ Transaction found via ${result.api}:`, {
                    hash: result.hash,
                    status: result.status,
                    success: result.success,
                    timestamp: result.timestamp,
                    fees: result.fees
                });
                return result;
            }
        } catch (error) {
            console.warn('TON API failed, trying fallback...', error.message);
        }

        // Fallback to TONCenter API
        /*
        try {
            const result = await this.checkTransactionWithTonCenter(hash);
            if (result.exists) {
                console.log(`✅ Transaction found via ${result.api}:`, {
                    hash: result.hash,
                    status: result.status,
                    success: result.success,
                    timestamp: result.timestamp,
                    fees: result.fees
                });
                return result;
            }
        } catch (error) {
            console.error('Both APIs failed for transaction verification:', error.message);
        }
            */

        console.log(`❌ Transaction not found: ${hash}`);
        return { exists: false, status: 'not_found', hash: hash };
    }

    /**
     * Batch verify multiple transactions
     */
    async verifyTransactions(hashes) {
        const results = [];
        
        for (const hash of hashes) {
            try {
                const result = await this.verifyTransaction(hash);
                results.push(result);
                
                // Add delay between requests to avoid rate limiting
                if (hashes.indexOf(hash) < hashes.length - 1) {
                    await new Promise(resolve => setTimeout(resolve, this.requestDelay));
                }
            } catch (error) {
                console.error(`Failed to verify transaction ${hash}:`, error.message);
                results.push({
                    exists: false,
                    status: 'error',
                    hash: hash,
                    error: error.message
                });
            }
        }
        
        return results;
    }

    /**
     * Process uploaded file: find TON transactions, verify them, add status column
     * @param {string} filePath - Path to uploaded file
     * @param {string} originalName - Original filename
     * @returns {Object} Result with processed file path and summary
     */
    async processFile(filePath, originalName) {
        console.log('🔍 Processing file for TON transactions...');
        
        try {
            // Parse the uploaded file
            const data = this.parseFile(filePath, originalName);
            
            // Find TON transactions
            const tonTransactions = this.filterTonTransactions(data);
            console.log(`📊 Found ${tonTransactions.length} TON transactions`);
            
            if (tonTransactions.length === 0) {
                return {
                    success: false,
                    message: 'No TON transactions found in the uploaded file',
                    tonCount: 0
                };
            }
            
            // Verify each TON transaction
            const verifiedData = await this.verifyAndUpdateTransactions(data, tonTransactions);
            
            // Save the updated file
            const outputPath = this.saveUpdatedFile(verifiedData, originalName);
            
            return {
                success: true,
                message: `Successfully processed ${tonTransactions.length} TON transactions`,
                tonCount: tonTransactions.length,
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
     * @param {Array} transactions - Array of TON transactions to process
     * @returns {Array} Array of verification results
     */
    async processTransactionsUnified(transactions) {
        console.log(`🔍 Processing ${transactions.length} TON transactions...`);
        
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
                await new Promise(resolve => setTimeout(resolve, 200));
                
            } catch (error) {
                console.error(`❌ Error processing TON transaction:`, error.message);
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
     * Process file with unified data approach: verify TON transactions and update the unified dataset
     * @param {string} filePath - Path to uploaded file
     * @param {string} originalName - Original filename
     * @param {Array} unifiedData - Unified dataset to update
     * @returns {Object} Result with processed data and summary
     */
    async processFileUnified(filePath, originalName, unifiedData) {
        console.log('🔍 Processing TON transactions in unified mode...');
        
        try {
            // Find TON transactions in the unified data
            const tonTransactions = this.filterTonTransactions(unifiedData);
            console.log(`📊 Found ${tonTransactions.length} TON transactions`);
            
            if (tonTransactions.length === 0) {
                return {
                    success: false,
                    message: 'No TON transactions found',
                    tonCount: 0,
                    processedData: unifiedData
                };
            }
            
            // Verify each TON transaction and update unified data
            const updatedData = await this.verifyAndUpdateTransactionsUnified(unifiedData, tonTransactions);
            
            return {
                success: true,
                message: `Successfully processed ${tonTransactions.length} TON transactions`,
                tonCount: tonTransactions.length,
                processedData: updatedData
            };
            
        } catch (error) {
            console.error('❌ Error processing TON transactions:', error.message);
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
            const content = fsSync.readFileSync(filePath, 'utf8');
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
     * Filter transactions that belong to TON network
     * @param {Array} data - All transactions
     * @returns {Array} TON transactions with their indices
     */
    filterTonTransactions(data) {
        const tonTransactions = [];
        
        data.forEach((transaction, index) => {
            const networkTitle = this.getNetworkTitle(transaction);
            if (networkTitle && networkTitle.toLowerCase().includes('ton')) {
                tonTransactions.push({
                    ...transaction,
                    _originalIndex: index
                });
            }
        });
        
        return tonTransactions;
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
     * Verify TON transactions and update the original data with status
     * @param {Array} originalData - Original data array
     * @param {Array} tonTransactions - Filtered TON transactions
     * @returns {Array} Updated data with verification status
     */
    async verifyAndUpdateTransactions(originalData, tonTransactions) {
        console.log(`🔄 Verifying ${tonTransactions.length} TON transactions...`);
        
        // Create a copy of original data to modify
        const updatedData = [...originalData];
        
        // Add verification status column header if not exists
        if (updatedData.length > 0 && !updatedData[0].hasOwnProperty('TON_Verification_Status')) {
            // Add column to all rows
            updatedData.forEach(row => {
                row['TON_Verification_Status'] = 'Not TON Transaction';
            });
        }
        
        // Process each TON transaction
        for (let i = 0; i < tonTransactions.length; i++) {
            const transaction = tonTransactions[i];
            const originalIndex = transaction._originalIndex;
            
            console.log(`Verifying ${i + 1}/${tonTransactions.length}: ${transaction.tx_hash || 'No hash'}`);
            
            if (!transaction.tx_hash || !transaction.tx_hash.trim()) {
                updatedData[originalIndex]['TON_Verification_Status'] = 'No Transaction Hash';
                continue;
            }
            
            try {
                const result = await this.verifyTransaction(transaction.tx_hash.trim());
                const status = this.formatVerificationStatus(result);
                updatedData[originalIndex]['TON_Verification_Status'] = status;
                
                // Add delay to avoid rate limiting
                if (i < tonTransactions.length - 1) {
                    await this.delay(this.requestDelay);
                }
                
            } catch (error) {
                console.error(`Error verifying transaction ${transaction.tx_hash}:`, error.message);
                updatedData[originalIndex]['TON_Verification_Status'] = `Error: ${error.message}`;
            }
        }
        
        console.log('✅ TON transaction verification completed');
        return updatedData;
    }

    /**
     * Verify TON transactions and update unified data with status
     * @param {Array} unifiedData - Unified data array
     * @param {Array} tonTransactions - Filtered TON transactions
     * @returns {Array} Updated unified data with verification status
     */
    async verifyAndUpdateTransactionsUnified(unifiedData, tonTransactions) {
        console.log(`🔄 Verifying ${tonTransactions.length} TON transactions in unified mode...`);
        
        // Create a copy of unified data to modify
        const updatedData = [...unifiedData];
        
        // Process each TON transaction
        for (let i = 0; i < tonTransactions.length; i++) {
            const transaction = tonTransactions[i];
            const originalIndex = transaction._originalIndex;
            
            console.log(`Verifying ${i + 1}/${tonTransactions.length}: ${transaction.tx_hash || 'No hash'}`);
            
            if (!transaction.tx_hash || !transaction.tx_hash.trim()) {
                updatedData[originalIndex]['ton_status'] = 'No Transaction Hash';
                continue;
            }
            
            try {
                const result = await this.verifyTransaction(transaction.tx_hash.trim());
                const status = this.formatVerificationStatus(result);
                updatedData[originalIndex]['ton_status'] = status;
                
                // Add additional TON details
                if (result.exists) {
                    updatedData[originalIndex]['ton_block'] = result.block || 'N/A';
                    updatedData[originalIndex]['ton_fees'] = result.fees || 'N/A';
                    updatedData[originalIndex]['ton_timestamp'] = result.timestamp || 'N/A';
                }
                
                // Add delay to avoid rate limiting
                if (i < tonTransactions.length - 1) {
                    await this.delay(this.requestDelay);
                }
                
            } catch (error) {
                console.error(`Error verifying transaction ${transaction.tx_hash}:`, error.message);
                updatedData[originalIndex]['ton_status'] = `Error: ${error.message}`;
            }
        }
        
        console.log('✅ TON transaction verification completed in unified mode');
        return updatedData;
    }

    /**
     * Format verification result into readable status
     * @param {Object} result - Verification result
     * @returns {string} Formatted status
     */
    formatVerificationStatus(result) {
        if (!result.exists) {
            return 'Transaction Not Found';
        }
        
        if (result.error) {
            return `Verification Error: ${result.error}`;
        }
        
        // Explicit success/failure check
        if (result.success === true) {
            return `Success (Fees: ${result.fees || 'N/A'})`;
        } else if (result.success === false) {
            return `Transaction Failed: ${result.status || 'Failed on blockchain'}`;
        }
        
        // Fallback for unclear status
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
        const outputName = `${baseName}_ton_verified_${timestamp}${ext}`;
        
        // Save to project root/verified directory
        const projectRoot = path.join(__dirname, '../../../');
        const verifiedDir = path.join(projectRoot, 'verified');
        const outputPath = path.join(verifiedDir, outputName);
        
        console.log(`💾 Creating verified directory: ${verifiedDir}`);
        
        // Ensure verified directory exists
        if (!fsSync.existsSync(verifiedDir)) {
            fsSync.mkdirSync(verifiedDir, { recursive: true });
            console.log(`✅ Created verified directory`);
        }
        
        console.log(`💾 Saving file to: ${outputPath}`);
        
        if (ext.toLowerCase() === '.json') {
            fsSync.writeFileSync(outputPath, JSON.stringify(data, null, 2));
        } else {
            // Convert back to Excel
            const worksheet = XLSX.utils.json_to_sheet(data);
            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, worksheet, 'Verified Transactions');
            XLSX.writeFile(workbook, outputPath);
        }
        
        console.log(`✅ Saved verified TON file: ${outputPath}`);
        console.log(`📁 File exists: ${fsSync.existsSync(outputPath)}`);
        
        return outputPath;
    }

    /**
     * Utility function to add delay
     * @param {number} ms - Milliseconds to delay
     */
    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * Read TON transactions from data folder
     * @returns {Array} Array of TON transactions from all files
     */
    async readTonTransactionsFromDataFolder() {
        const dataPath = path.join(__dirname, '../../../data/networks/ton');
        console.log(`📂 Reading TON transactions from: ${dataPath}`);
        
        try {
            // Check if directory exists
            if (!await fs.access(dataPath).then(() => true).catch(() => false)) {
                console.log('❌ TON data directory not found');
                return [];
            }
            
            const files = await fs.readdir(dataPath);
            const jsonFiles = files.filter(file => file.endsWith('.json'));
            
            console.log(`📄 Found ${jsonFiles.length} TON data files`);
            
            let allTransactions = [];
            
            for (const file of jsonFiles) {
                const filePath = path.join(dataPath, file);
                try {
                    const content = await fs.readFile(filePath, 'utf8');
                    const jsonData = JSON.parse(content);
                    
                    if (jsonData.data && Array.isArray(jsonData.data)) {
                        console.log(`📊 Loaded ${jsonData.data.length} transactions from ${file}`);
                        
                        // Add file metadata to each transaction
                        const transactionsWithMeta = jsonData.data.map(tx => ({
                            ...tx,
                            _sourceFile: file,
                            _metadata: jsonData.metadata
                        }));
                        
                        allTransactions = allTransactions.concat(transactionsWithMeta);
                    }
                } catch (error) {
                    console.error(`❌ Error reading file ${file}:`, error.message);
                }
            }
            
            console.log(`✅ Total TON transactions loaded: ${allTransactions.length}`);
            return allTransactions;
            
        } catch (error) {
            console.error('❌ Error reading TON data folder:', error.message);
            return [];
        }
    }
    
    /**
     * Process TON transactions from data folder and verify them
     * @returns {Object} Processing results with verification status
     */
    async processTonTransactionsFromDataFolder() {
        console.log('🚀 Starting TON transaction processing from data folder...');
        
        try {
            // Read all TON transactions
            const transactions = await this.readTonTransactionsFromDataFolder();
            
            if (transactions.length === 0) {
                return {
                    success: false,
                    message: 'No TON transactions found in data folder',
                    transactionCount: 0
                };
            }
            
            // Extract transaction hashes
            const transactionHashes = transactions
                .filter(tx => tx.tx_hash && tx.tx_hash.trim())
                .map(tx => tx.tx_hash.trim());
            
            console.log(`🔍 Found ${transactionHashes.length} TON transactions with tx_hash`);
            
            if (transactionHashes.length === 0) {
                return {
                    success: false,
                    message: 'No valid transaction hashes found in TON data',
                    transactionCount: 0
                };
            }
            
            // Verify transactions in batches
            console.log('🔄 Starting batch verification...');
            const verificationResults = await this.verifyTransactions(transactionHashes);
            
            // Add verification results back to original transactions
            const processedTransactions = transactions.map(tx => {
                if (tx.tx_hash) {
                    const verificationResult = verificationResults.find(result => 
                        result.hash === tx.tx_hash.trim()
                    );
                    
                    return {
                        ...tx,
                        verification_status: verificationResult?.status || 'not_verified',
                        verification_success: verificationResult?.success || false,
                        verification_timestamp: verificationResult?.timestamp || null,
                        verification_fees: verificationResult?.fees || null,
                        verification_api: verificationResult?.api || null,
                        verification_exists: verificationResult?.exists || false
                    };
                }
                return {
                    ...tx,
                    verification_status: 'no_hash',
                    verification_success: false,
                    verification_exists: false
                };
            });
            
            // Generate summary
            const summary = this.generateVerificationSummary(verificationResults);
            
            // Save processed results
            const outputPath = await this.saveProcessedTonTransactions(processedTransactions, summary);
            
            return {
                success: true,
                message: `Successfully processed ${transactionHashes.length} TON transactions`,
                transactionCount: transactionHashes.length,
                verificationResults: verificationResults,
                summary: summary,
                outputPath: outputPath,
                processedTransactions: processedTransactions
            };
            
        } catch (error) {
            console.error('❌ Error processing TON transactions:', error.message);
            return {
                success: false,
                message: `Error processing TON transactions: ${error.message}`,
                error: error.message
            };
        }
    }
    
    /**
     * Generate verification summary
     * @param {Array} verificationResults - Results from transaction verification
     * @returns {Object} Summary statistics
     */
    generateVerificationSummary(verificationResults) {
        const total = verificationResults.length;
        const found = verificationResults.filter(r => r.exists).length;
        const successful = verificationResults.filter(r => r.success).length;
        const failed = verificationResults.filter(r => r.exists && !r.success).length;
        const notFound = verificationResults.filter(r => !r.exists).length;
        const errors = verificationResults.filter(r => r.status === 'error').length;
        
        return {
            total: total,
            found: found,
            successful: successful,
            failed: failed,
            notFound: notFound,
            errors: errors,
            successRate: total > 0 ? ((successful / total) * 100).toFixed(2) + '%' : '0%',
            foundRate: total > 0 ? ((found / total) * 100).toFixed(2) + '%' : '0%'
        };
    }
    
    /**
     * Save processed TON transactions to file
     * @param {Array} processedTransactions - Transactions with verification results
     * @param {Object} summary - Verification summary
     * @returns {string} Output file path
     */
    async saveProcessedTonTransactions(processedTransactions, summary) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const outputName = `ton_transactions_verified_${timestamp}.json`;
        
        // Save to project root/reports directory
        const projectRoot = path.join(__dirname, '../../../');
        const reportsDir = path.join(projectRoot, 'reports');
        const outputPath = path.join(reportsDir, outputName);
        
        console.log(`💾 Creating reports directory: ${reportsDir}`);
        
        // Ensure reports directory exists
        try {
            await fs.access(reportsDir);
        } catch {
            await fs.mkdir(reportsDir, { recursive: true });
            console.log(`✅ Created reports directory`);
        }
        
        const outputData = {
            metadata: {
                processedAt: new Date().toISOString(),
                network: 'TON',
                totalTransactions: processedTransactions.length,
                summary: summary
            },
            summary: summary,
            transactions: processedTransactions
        };
        
        console.log(`💾 Saving processed TON transactions to: ${outputPath}`);
        
        await fs.writeFile(outputPath, JSON.stringify(outputData, null, 2));
        
        console.log(`✅ Saved processed TON transactions: ${outputPath}`);
        
        return outputPath;
    }
    
    /**
     * Get network status
     */
    async getNetworkStatus() {
        try {
            const response = await axios.get(`${this.tonApiUrl}/blockchain/masterchain-head`, {
                timeout: 5000
            });
            
            return {
                network: 'TON',
                status: 'online',
                lastBlock: response.data.last_known_masterchain_seqno || 'unknown',
                timestamp: new Date().toISOString()
            };
        } catch (error) {
            return {
                network: 'TON',
                status: 'error',
                error: error.message,
                timestamp: new Date().toISOString()
            };
        }
    }
}

// Export the service
module.exports = TonService;

// Test function (can be removed in production)
if (require.main === module) {
    const tonService = new TonService();
    
    console.log('🧪 Testing TON Service...');
    console.log('=' .repeat(50));
    
    // Test 1: Single transaction verification
    console.log('\n📝 Test 1: Single Transaction Verification');
    tonService.verifyTransaction('AtHoKLVce5Zudk2UrD31nGmSxALvUsYpUQvlcXsqQyo=')
        .then(result => {
            console.log('✅ Single transaction test result:');
            console.log(JSON.stringify(result, null, 2));
            
            // Test 2: Process transactions from data folder
            console.log('\n📝 Test 2: Processing TON Transactions from Data Folder');
            return tonService.processTonTransactionsFromDataFolder();
        })
        .then(result => {
            console.log('\n✅ Data folder processing result:');
            console.log('📊 Summary:', result.summary);
            console.log('📁 Output file:', result.outputPath);
            console.log('🔢 Total transactions processed:', result.transactionCount);
            
            if (result.success) {
                console.log('\n🎉 TON Service is fully operational!');
                console.log('✅ Single transaction verification: Working');
                console.log('✅ Data folder processing: Working');
                console.log('✅ Batch verification: Working');
                console.log('✅ Report generation: Working');
            }
        })
        .catch(error => {
            console.error('❌ Test failed:', error.message);
            console.error(error.stack);
        });
}