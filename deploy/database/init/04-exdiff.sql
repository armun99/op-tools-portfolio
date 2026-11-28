-- exdiffWatcher database (separate from main DB_NAME; same MySQL instance)
CREATE DATABASE IF NOT EXISTS exdiff CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE exdiff;

CREATE TABLE IF NOT EXISTS sources (
  id VARCHAR(255) PRIMARY KEY,
  title VARCHAR(255),
  code VARCHAR(255),
  price_source VARCHAR(255),
  exchange_code VARCHAR(255),
  threshold DECIMAL(5,2) DEFAULT NULL,
  sources_threshold DECIMAL(5,2) DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS exchange_excluded_symbols (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  exchange VARCHAR(32) NOT NULL,
  symbol VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_exchange_symbol (exchange, symbol),
  KEY idx_exchange (exchange)
);
