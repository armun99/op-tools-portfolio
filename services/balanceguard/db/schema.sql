-- BalanceGuard schema (run once on your MySQL database)
-- Default table names; override via BALANCEGUARD_WALLET_TABLE / BALANCEGUARD_LIMITS_TABLE

CREATE TABLE IF NOT EXISTS wallet_addresses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE COMMENT 'Wallet key used by monitors, e.g. TRX-H, ETH-FEE',
    network VARCHAR(20) NOT NULL COMMENT 'TRX, BNB, ETH, SOL, ...',
    address TEXT NOT NULL COMMENT 'AES-256-GCM encrypted (enc:v1:...) via ADDRESS_ENCRYPTION_KEY'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS currency_limits (
    id INT AUTO_INCREMENT PRIMARY KEY,
    currency VARCHAR(50) NOT NULL UNIQUE COMMENT 'Limit key, e.g. USDT-TRX, BNB-H, TRX-FEE',
    limit_value DECIMAL(65, 18) NOT NULL COMMENT 'Alert when balance falls below this value'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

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
