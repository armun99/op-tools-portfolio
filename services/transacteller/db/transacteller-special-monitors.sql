-- Categorized addresses for dedicated monitor init functions (eth collect/fee/terminal, trx fee, xrp, …)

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
