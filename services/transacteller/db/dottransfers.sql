-- Normal (below-limit) DOT transfers. Large transfers go to transacteller_huge_transfers.
-- Auto-created by dotCheck.js on first run; this file is for manual installs.

CREATE TABLE IF NOT EXISTS dottransfers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    hash VARCHAR(512) NOT NULL,
    amount DECIMAL(30,10) DEFAULT NULL,
    `from` VARCHAR(512) DEFAULT NULL,
    `to` VARCHAR(512) DEFAULT NULL,
    tokenSymbol VARCHAR(255) DEFAULT 'DOT',
    contract_type VARCHAR(512) DEFAULT 'native',
    fee DECIMAL(20,8) DEFAULT 0,
    network VARCHAR(50) DEFAULT 'DOT',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_hash (hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
