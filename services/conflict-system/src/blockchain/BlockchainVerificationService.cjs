const fs = require('fs');
const path = require('path');

// Import network services
const BitcoinService = require('./BitcoinService');
const EthereumService = require('./EthereumService');
const PolkadotService = require('./PolkadotService');
const TONService = require('./TONService');

/**
 * Blockchain Verification Service
 * Main orchestrator for all network-specific verification services
 */
class BlockchainVerificationService {
  constructor(config = {}) {
    this.config = {
      concurrentVerifications: 5, // Max concurrent verifications
      batchSize: 10,             // Transactions per batch
      ...config
    };
    
    // Initialize network services
    this.networkServices = new Map();
    this.initializeNetworkServices();
  }

  /**
   * Initialize all network verification services
   */
  initializeNetworkServices() {
    // Add network services with their normalized names
    this.networkServices.set('bitcoin', new BitcoinService());
    this.networkServices.set('ethereum', new EthereumService());
    this.networkServices.set('polkadot', new PolkadotService());
    this.networkServices.set('ton', new TONService());
    
    // Add aliases for common network variations
    this.networkServices.set('btc', this.networkServices.get('bitcoin'));
    this.networkServices.set('eth', this.networkServices.get('ethereum'));
    this.networkServices.set('dot', this.networkServices.get('polkadot'));
    
    console.log(`🔗 Initialized ${this.networkServices.size} blockchain verification services`);
  }

  /**
   * Get network service by name
   * @param {string} networkName - Network name (normalized)
   * @returns {BaseNetworkService|null} Network service instance
   */
  getNetworkService(networkName) {
    const normalizedName = networkName.toLowerCase().trim();
    return this.networkServices.get(normalizedName) || null;
  }

  /**
   * Verify a single transaction
   * @param {string} networkName - Network name
   * @param {string} txHash - Transaction hash
   * @param {Object} transactionData - Original transaction data
   * @returns {Promise<Object>} Verification result
   */
  async verifySingleTransaction(networkName, txHash, transactionData = {}) {
    const service = this.getNetworkService(networkName);
    
    if (!service) {
      return {
        network: networkName,
        txHash: txHash,
        exists: false,
        verified: false,
        error: `No verification service available for network: ${networkName}`,
        status: 'UNSUPPORTED_NETWORK',
        timestamp: new Date().toISOString()
      };
    }

    try {
      return await service.verifyTransaction(txHash, transactionData);
    } catch (error) {
      return {
        network: networkName,
        txHash: txHash,
        exists: false,
        verified: false,
        error: error.message,
        status: 'VERIFICATION_ERROR',
        timestamp: new Date().toISOString()
      };
    }
  }

  /**
   * Verify transactions from a network-specific data file
   * @param {string} filePath - Path to network data file
   * @returns {Promise<Object>} Batch verification results
   */
  async verifyNetworkFile(filePath) {
    try {
      console.log(`🔍 Starting verification for file: ${path.basename(filePath)}`);
      
      // Read and parse the network data file
      const fileContent = fs.readFileSync(filePath, 'utf8');
      const fileData = JSON.parse(fileContent);
      
      const { metadata, data: transactions } = fileData;
      const networkName = metadata.normalizedName || metadata.networkName;
      
      console.log(`📊 Processing ${transactions.length} ${networkName} transactions`);
      
      // Verify transactions in batches
      const results = await this.verifyTransactionBatch(networkName, transactions);
      
      // Generate summary
      const summary = this.generateVerificationSummary(results, metadata);
      
      // Save verification results
      const resultPath = await this.saveVerificationResults(filePath, results, summary);
      
      console.log(`✅ Verification complete for ${networkName}: ${summary.verified}/${summary.total} found`);
      
      return {
        success: true,
        network: networkName,
        filePath: filePath,
        resultPath: resultPath,
        summary: summary,
        results: results
      };
      
    } catch (error) {
      console.error(`❌ Verification failed for ${filePath}: ${error.message}`);
      throw error;
    }
  }

  /**
   * Verify a batch of transactions for a specific network
   * @param {string} networkName - Network name
   * @param {Array} transactions - Array of transaction objects
   * @returns {Promise<Array>} Array of verification results
   */
  async verifyTransactionBatch(networkName, transactions) {
    const results = [];
    const batchSize = this.config.batchSize;
    
    // Process transactions in batches to avoid overwhelming APIs
    for (let i = 0; i < transactions.length; i += batchSize) {
      const batch = transactions.slice(i, i + batchSize);
      console.log(`🔄 Processing batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(transactions.length / batchSize)}`);
      
      // Verify batch with concurrency control
      const batchPromises = batch.map(async (transaction) => {
        const txHash = transaction.tx_hash || transaction.hash;
        if (!txHash) {
          return {
            network: networkName,
            txHash: null,
            exists: false,
            verified: false,
            error: 'No transaction hash found',
            status: 'MISSING_HASH',
            originalData: transaction,
            timestamp: new Date().toISOString()
          };
        }
        
        return await this.verifySingleTransaction(networkName, txHash, transaction);
      });
      
      const batchResults = await Promise.allSettled(batchPromises);
      
      // Process batch results
      batchResults.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          results.push(result.value);
        } else {
          results.push({
            network: networkName,
            txHash: batch[index].tx_hash || batch[index].hash,
            exists: false,
            verified: false,
            error: result.reason.message,
            status: 'BATCH_ERROR',
            originalData: batch[index],
            timestamp: new Date().toISOString()
          });
        }
      });
      
      // Rate limiting - wait between batches
      if (i + batchSize < transactions.length) {
        await this.delay(1000); // 1 second between batches
      }
    }
    
    return results;
  }

  /**
   * Generate verification summary statistics
   * @param {Array} results - Verification results
   * @param {Object} metadata - Original file metadata
   * @returns {Object} Summary statistics
   */
  generateVerificationSummary(results, metadata) {
    const total = results.length;
    const verified = results.filter(r => r.verified).length;
    const notFound = results.filter(r => r.status === 'NOT_FOUND').length;
    const errors = results.filter(r => r.status.includes('ERROR')).length;
    const discrepancies = results.filter(r => r.discrepancy && r.discrepancy.hasDiscrepancies).length;
    
    return {
      network: metadata.networkName,
      originalFile: metadata.originalFilename,
      processedAt: new Date().toISOString(),
      total: total,
      verified: verified,
      notFound: notFound,
      errors: errors,
      discrepancies: discrepancies,
      verificationRate: total > 0 ? ((verified / total) * 100).toFixed(2) + '%' : '0%',
      successRate: total > 0 ? (((total - errors) / total) * 100).toFixed(2) + '%' : '0%'
    };
  }

  /**
   * Save verification results to file
   * @param {string} originalFilePath - Original network data file path
   * @param {Array} results - Verification results
   * @param {Object} summary - Verification summary
   * @returns {Promise<string>} Path to saved results file
   */
  async saveVerificationResults(originalFilePath, results, summary) {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const originalName = path.parse(originalFilePath).name;
    const resultFileName = `${timestamp}_${originalName}_verification_results.json`;
    
    // Save to verification results directory
    const resultsDir = path.join('data', 'verification-results');
    if (!fs.existsSync(resultsDir)) {
      fs.mkdirSync(resultsDir, { recursive: true });
    }
    
    const resultPath = path.join(resultsDir, resultFileName);
    
    const resultData = {
      metadata: {
        originalFile: originalFilePath,
        verifiedAt: new Date().toISOString(),
        version: '1.0.0',
        category: 'verification-results'
      },
      summary: summary,
      results: results
    };
    
    fs.writeFileSync(resultPath, JSON.stringify(resultData, null, 2));
    console.log(`💾 Verification results saved to: ${resultPath}`);
    
    return resultPath;
  }

  /**
   * Get list of supported networks
   * @returns {Array} Array of supported network names
   */
  getSupportedNetworks() {
    return Array.from(new Set(this.networkServices.keys()));
  }

  /**
   * Get network service status for all networks
   * @returns {Promise<Object>} Status of all network services
   */
  async getAllNetworkStatus() {
    const statusPromises = Array.from(this.networkServices.entries()).map(async ([name, service]) => {
      try {
        const status = await service.getNetworkStatus();
        return { network: name, ...status };
      } catch (error) {
        return {
          network: name,
          status: 'error',
          error: error.message,
          timestamp: new Date().toISOString()
        };
      }
    });
    
    const statuses = await Promise.allSettled(statusPromises);
    return statuses.map(result => result.status === 'fulfilled' ? result.value : result.reason);
  }

  /**
   * Delay utility
   * @param {number} ms - Milliseconds to delay
   * @returns {Promise} Promise that resolves after delay
   */
  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

module.exports = BlockchainVerificationService;
