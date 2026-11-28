-- exdiffWatcher tables (on EXDIFF_DB_* server, not main TT database)
CREATE TABLE IF NOT EXISTS sources (
  id VARCHAR(255) PRIMARY KEY,
  title VARCHAR(255),
  code VARCHAR(255),
  price_source VARCHAR(255),
  exchange_code VARCHAR(255),
  threshold DECIMAL(5,2) DEFAULT NULL,
  sources_threshold DECIMAL(5,2) DEFAULT NULL
);

-- Pre-existing on exdiff server; auto-created if missing
CREATE TABLE IF NOT EXISTS exchange_excluded_symbols (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  exchange VARCHAR(32) NOT NULL,
  symbol VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_exchange_symbol (exchange, symbol),
  KEY idx_exchange (exchange)
);

-- Migration for existing installs:
-- ALTER TABLE sources ADD COLUMN sources_threshold DECIMAL(5,2) DEFAULT NULL;
-- UPDATE sources SET sources_threshold = 5 WHERE sources_threshold IS NULL;
-- ALTER TABLE sources DROP COLUMN source_threshold;  -- typo column; use sources_threshold instead
