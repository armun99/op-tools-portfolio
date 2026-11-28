-- Current Transacteller product tables (env defaults: transacteller_*)
-- Legacy names (TransactellerAddresses, hugetransfers1, …) come from 01-trondatabase.sql

CREATE TABLE IF NOT EXISTS transacteller_addresses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    address VARCHAR(512) NOT NULL,
    network VARCHAR(50) NOT NULL,
    label VARCHAR(255) NOT NULL DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_network (network),
    INDEX idx_address (address(191))
);

CREATE TABLE IF NOT EXISTS transacteller_addressbook (
    id INT AUTO_INCREMENT PRIMARY KEY,
    address VARCHAR(512) NOT NULL UNIQUE,
    label VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS transacteller_huge_transfers (
    ID INT AUTO_INCREMENT PRIMARY KEY,
    hash VARCHAR(512) NOT NULL,
    amount DECIMAL(30,10) DEFAULT NULL,
    `from` VARCHAR(512) NOT NULL,
    `to` VARCHAR(512) NOT NULL,
    tokenSymbol VARCHAR(255) DEFAULT NULL,
    contract_type VARCHAR(512) DEFAULT NULL,
    fee DECIMAL(20,8) DEFAULT NULL,
    sent_to_telegram TINYINT(1) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    network VARCHAR(50) NOT NULL,
    UNIQUE KEY uk_hash (hash),
    INDEX idx_pending_telegram (sent_to_telegram, created_at DESC)
);

CREATE TABLE IF NOT EXISTS transacteller_limits (
    id INT AUTO_INCREMENT PRIMARY KEY,
    symbol VARCHAR(50) NOT NULL,
    limit_value DECIMAL(30,10) NOT NULL,
    UNIQUE KEY uk_symbol (symbol)
);

CREATE TABLE IF NOT EXISTS transacteller_special_monitors (
    id INT AUTO_INCREMENT PRIMARY KEY,
    address VARCHAR(512) NOT NULL,
    category VARCHAR(50) NOT NULL,
    network VARCHAR(50) NOT NULL,
    label VARCHAR(255) DEFAULT NULL,
    cycle_ms INT NOT NULL,
    cycle_ms_2 INT DEFAULT NULL,
    enabled TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_category (category),
    INDEX idx_enabled (enabled),
    INDEX idx_category_enabled (category, enabled)
);

CREATE TABLE IF NOT EXISTS transacteller_special_monitors_test (
    id INT AUTO_INCREMENT PRIMARY KEY,
    address VARCHAR(512) NOT NULL,
    category VARCHAR(50) NOT NULL,
    network VARCHAR(50) NOT NULL,
    label VARCHAR(255) DEFAULT NULL,
    cycle_ms INT NOT NULL,
    cycle_ms_2 INT DEFAULT NULL,
    enabled TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_category (category),
    INDEX idx_enabled (enabled),
    INDEX idx_category_enabled (category, enabled)
);

CREATE TABLE IF NOT EXISTS transacteller_addresses_test (
    id INT AUTO_INCREMENT PRIMARY KEY,
    address VARCHAR(512) NOT NULL,
    network VARCHAR(50) NOT NULL,
    label VARCHAR(255) NOT NULL DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_network (network),
    INDEX idx_address (address(191))
);

CREATE TABLE IF NOT EXISTS transacteller_addressbook_test (
    id INT AUTO_INCREMENT PRIMARY KEY,
    address VARCHAR(512) NOT NULL UNIQUE,
    label VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
