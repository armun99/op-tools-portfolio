-- Transacteller: inbound hot-wallet watchlist (unknown senders)

CREATE TABLE IF NOT EXISTS transacteller_input_watch_addresses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  network VARCHAR(50) NOT NULL,
  address VARCHAR(512) NOT NULL,
  label VARCHAR(255) NOT NULL DEFAULT '',
  enabled TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_network_address (network, address(191)),
  INDEX idx_enabled_network (enabled, network)
);

CREATE TABLE IF NOT EXISTS transacteller_input_transfers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  hash VARCHAR(512) NOT NULL,
  amount DECIMAL(30,10) DEFAULT NULL,
  `from` VARCHAR(512) NOT NULL,
  `to` VARCHAR(512) NOT NULL,
  tokenSymbol VARCHAR(255) DEFAULT NULL,
  contract_type VARCHAR(512) DEFAULT NULL,
  fee DECIMAL(20,8) DEFAULT NULL,
  network VARCHAR(50) NOT NULL,
  watched_label VARCHAR(255) DEFAULT NULL,
  sent_to_telegram TINYINT(1) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_hash (hash),
  INDEX idx_pending_telegram (sent_to_telegram, created_at DESC),
  INDEX idx_network_created (network, created_at DESC)
);

CREATE TABLE IF NOT EXISTS transacteller_input_watch_addresses_test LIKE transacteller_input_watch_addresses;
CREATE TABLE IF NOT EXISTS transacteller_input_transfers_test LIKE transacteller_input_transfers;
