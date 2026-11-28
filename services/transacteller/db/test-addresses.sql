-- Transacteller product tables (test/staging)
-- Production equivalents: transacteller_addresses, transacteller_addressbook

CREATE TABLE IF NOT EXISTS transacteller_addresses_test (
    id INT AUTO_INCREMENT PRIMARY KEY,
    address VARCHAR(512) NOT NULL,
    network VARCHAR(50) NOT NULL,
    label VARCHAR(255) NOT NULL DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_test_network_address (network, address),
    INDEX idx_test_network (network)
);

CREATE TABLE IF NOT EXISTS transacteller_addressbook_test (
    id INT AUTO_INCREMENT PRIMARY KEY,
    address VARCHAR(512) NOT NULL UNIQUE,
    label VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
