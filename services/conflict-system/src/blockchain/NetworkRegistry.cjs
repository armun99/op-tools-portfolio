/**
 * Network Registry - Centralized management of blockchain network services
 * Provides extensible architecture for adding new blockchain networks
 */

class NetworkRegistry {
    constructor() {
        this.networks = new Map();
        this.networkMappings = new Map();
        this.initializeNetworkMappings();
    }

    /**
     * Initialize network ID and name mappings
     */
    initializeNetworkMappings() {
        // Network ID mappings (based on your data structure)
        this.networkMappings.set(1, 'bitcoin');
        this.networkMappings.set(2, 'ethereum');
        this.networkMappings.set(262, 'ton');
        this.networkMappings.set(4, 'binance');
        this.networkMappings.set(155, 'arbitrum');
        this.networkMappings.set(6, 'solana');
        this.networkMappings.set(7, 'cardano');
        this.networkMappings.set(8, 'polkadot');
        this.networkMappings.set(9, 'ripple');
        this.networkMappings.set(10, 'sui');
        this.networkMappings.set(11, 'lightning');
        this.networkMappings.set(14, 'polygon');
        this.networkMappings.set(15, 'tron');
        this.networkMappings.set(276, 'sonic');
        this.networkMappings.set(16, 'avax');
        
        // Network name variations for flexible detection
        this.networkAliases = {
            'ethereum': ['ethereum', 'eth', 'ether'],
            'ton': ['ton', 'toncoin', 'the open network'],
            'bitcoin': ['bitcoin', 'btc'],
            'binance': ['binance', 'bsc', 'binance smart chain', 'bnb'],
            'arbitrum': ['arbitrum', 'arbitrum one', 'arb'],
            'solana': ['solana', 'sol'],
            'cardano': ['cardano', 'ada'],
            'polkadot': ['polkadot', 'dot'],
            'ripple': ['ripple', 'xrp'],
            'sui': ['sui'],
            'lightning': ['lightning', 'lightning network'],
            'polygon': ['polygon', 'matic', 'Polygon POS', 'polygon mainnet', 'matic network'],
            'tron': ['tron', 'trc20', 'trc-20', 'tron network'],
            'sonic': ['sonic', 'sonic labs', 'sonic chain', 'sonic network'],
            'avax': ['avax', 'avalanche', 'avalanche c-chain', 'avalanche mainnet', 'avax c-chain']
        };
    }

    /**
     * Register a network service
     * @param {string} networkName - Network name (e.g., 'ethereum', 'ton')
     * @param {Object} serviceClass - Network service class
     */
    registerNetwork(networkName, serviceClass) {
        this.networks.set(networkName.toLowerCase(), serviceClass);
        console.log(`📝 Registered network service: ${networkName}`);
    }

    /**
     * Get registered networks
     * @returns {Array} List of registered network names
     */
    getRegisteredNetworks() {
        return Array.from(this.networks.keys());
    }

    /**
     * Get network service by name
     * @param {string} networkName - Network name
     * @returns {Object|null} Network service instance
     */
    getNetworkService(networkName) {
        const ServiceClass = this.networks.get(networkName.toLowerCase());
        return ServiceClass ? new ServiceClass() : null;
    }

    /**
     * Get network service by name (alias for getNetworkService)
     * @param {string} networkName - Network name
     * @returns {Object|null} Network service instance
     */
    getService(networkName) {
        return this.getNetworkService(networkName);
    }

    /**
     * Detect network from transaction data
     * @param {Object} transaction - Transaction object
     * @returns {string|null} Detected network name
     */
    detectNetwork(transaction) {
        // Method 1: Check network_id field
        if (transaction.network_id && this.networkMappings.has(transaction.network_id)) {
            const detectedNetwork = this.networkMappings.get(transaction.network_id);
            if (detectedNetwork === 'binance') {
                console.log(`🔍 Detected Binance transaction by network_id=${transaction.network_id}:`, {
                    tx_hash: transaction.tx_hash,
                    network_id: transaction.network_id,
                    network_title: transaction['network-title'] || transaction.network_title
                });
            }
            return detectedNetwork;
        }

        // Method 2: Check network-title field and variations
        const networkFields = [
            'network-title', 'network_title', 'Network-Title', 'Network_Title',
            'network', 'Network', 'networkName', 'network_name'
        ];

        for (const field of networkFields) {
            if (transaction[field] && typeof transaction[field] === 'string') {
                const networkValue = transaction[field].trim().toLowerCase();
                
                // Direct match
                if (this.networks.has(networkValue)) {
                    return networkValue;
                }
                
                // Check aliases
                for (const [networkName, aliases] of Object.entries(this.networkAliases)) {
                    if (aliases.some(alias => networkValue.includes(alias))) {
                        return networkName;
                    }
                }
            }
        }

        // Method 3: Detect by transaction hash format
        if (transaction.tx_hash) {
            const hash = transaction.tx_hash.trim();
            
            // Ethereum-style (0x prefix, 64 hex chars)
            if (hash.match(/^0x[a-fA-F0-9]{64}$/)) {
                return 'ethereum';
            }
            
            // TON-style (64 hex chars without 0x)
            if (hash.match(/^[a-fA-F0-9]{64}$/) && !hash.startsWith('0x')) {
                return 'ton';
            }
            
            // Bitcoin-style (shorter hex)
            if (hash.match(/^[a-fA-F0-9]{32,64}$/) && hash.length < 64) {
                return 'bitcoin';
            }
        }

        return null;
    }

    /**
     * Filter transactions by network
     * @param {Array} data - All transactions
     * @param {string} targetNetwork - Target network name
     * @returns {Array} Filtered transactions with original indices
     */
    filterTransactionsByNetwork(data, targetNetwork) {
        const filteredTransactions = [];
        
        data.forEach((transaction, index) => {
            const detectedNetwork = this.detectNetwork(transaction);
            if (detectedNetwork === targetNetwork.toLowerCase()) {
                filteredTransactions.push({
                    ...transaction,
                    _originalIndex: index,
                    _detectedNetwork: detectedNetwork
                });
            }
        });
        
        return filteredTransactions;
    }

    /**
     * Get all transactions categorized by network
     * @param {Array} data - All transactions
     * @returns {Object} Transactions categorized by network
     */
    categorizeTransactionsByNetwork(data) {
        const categorized = {};
        const registeredNetworks = this.getRegisteredNetworks();
        
        // Initialize categories for registered networks
        registeredNetworks.forEach(network => {
            categorized[network] = [];
        });
        categorized['unknown'] = [];
        
        data.forEach((transaction, index) => {
            const detectedNetwork = this.detectNetwork(transaction);
            
            if (detectedNetwork && registeredNetworks.includes(detectedNetwork)) {
                categorized[detectedNetwork].push({
                    ...transaction,
                    _originalIndex: index,
                    _detectedNetwork: detectedNetwork
                });
            } else {
                categorized['unknown'].push({
                    ...transaction,
                    _originalIndex: index,
                    _detectedNetwork: 'unknown'
                });
            }
        });
        
        return categorized;
    }
}

module.exports = NetworkRegistry;
