-- Canonical balanceguard_monitors schema (matches production table layout)
CREATE TABLE IF NOT EXISTS balanceguard_monitors (
    id INT AUTO_INCREMENT PRIMARY KEY,
    label VARCHAR(80) NOT NULL,
    network VARCHAR(20) NOT NULL,
    address TEXT NOT NULL COMMENT 'AES-256-GCM encrypted via ADDRESS_ENCRYPTION_KEY',
    asset_type ENUM('native', 'token') NOT NULL DEFAULT 'native',
    contract_address VARCHAR(128) NULL,
    decimals INT NULL DEFAULT 18,
    limit_value DECIMAL(65, 18) NOT NULL DEFAULT 0,
    checker_key VARCHAR(40) NULL,
    cycle_ms INT NOT NULL DEFAULT 300000,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    symbol VARCHAR(50) NOT NULL DEFAULT '',
    threshold DECIMAL(65, 18) NOT NULL DEFAULT 0,
    poll_interval_ms INT NOT NULL DEFAULT 300000,
    enabled TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_network_enabled (network, enabled),
    INDEX idx_network_active (network, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
