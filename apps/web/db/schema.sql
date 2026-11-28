-- =============================================================================
-- OP Tools Web Dashboard — MySQL schema
-- =============================================================================
--
-- Run on your MySQL server. Two databases are used:
--
--   1) Main DB (DB_NAME, default: trondatabase)
--      Auth, Transacteller settings UI, BalanceGuard monitors
--
--   2) Exdiff DB (EXDIFF_DB_NAME, default: exdiff)
--      Exdiff Watcher sources & excluded symbols
--
-- Table names can be overridden in .env (see comments below).
-- The web app also auto-creates these on first request if missing.
--
-- Conflict System and Exchange Deposit Check do NOT use MySQL for the UI.
--
-- Usage:
--   mysql -u root -p < apps/web/db/schema.sql
--   — or run each section in phpMyAdmin
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1) MAIN DATABASE — set to your DB_NAME (default: trondatabase)
-- -----------------------------------------------------------------------------
CREATE DATABASE IF NOT EXISTS trondatabase
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE trondatabase;

-- Dashboard auth (DASHBOARD_USERS_TABLE, default: dashboard_users)
-- Super admin is seeded from DASHBOARD_SUPER_ADMIN_* in .env on first login.
CREATE TABLE IF NOT EXISTS dashboard_users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  email VARCHAR(255) NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('super_admin', 'admin', 'expert') NOT NULL DEFAULT 'expert',
  route_permissions JSON NOT NULL,
  write_permissions JSON NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Migration for tables created before email column was added:
-- ALTER TABLE dashboard_users ADD COLUMN email VARCHAR(255) NULL AFTER username;

-- Transacteller — monitoring addresses (ADDRESS_MONITORING_TABLE)
CREATE TABLE IF NOT EXISTS transacteller_addresses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  address VARCHAR(512) NOT NULL,
  network VARCHAR(50) NOT NULL,
  label VARCHAR(255) NOT NULL DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_network (network),
  INDEX idx_address (address(191))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Transacteller — address book (ADDRESS_BOOK_TABLE)
CREATE TABLE IF NOT EXISTS transacteller_addressbook (
  id INT AUTO_INCREMENT PRIMARY KEY,
  address VARCHAR(512) NOT NULL UNIQUE,
  label VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Transacteller — transfer alert limits (TRANSFER_LIMITS_TABLE)
CREATE TABLE IF NOT EXISTS transacteller_limits (
  id INT AUTO_INCREMENT PRIMARY KEY,
  symbol VARCHAR(50) NOT NULL,
  limit_value DECIMAL(30, 10) NOT NULL,
  UNIQUE KEY uk_symbol (symbol)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Transacteller — special monitors (SPECIAL_MONITORS_TABLE)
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Transacteller — huge transfers log (HUGE_TRANSFERS_TABLE; worker writes, UI may read)
CREATE TABLE IF NOT EXISTS transacteller_huge_transfers (
  ID INT AUTO_INCREMENT PRIMARY KEY,
  hash VARCHAR(512) NOT NULL,
  amount DECIMAL(30, 10) DEFAULT NULL,
  `from` VARCHAR(512) NOT NULL,
  `to` VARCHAR(512) NOT NULL,
  tokenSymbol VARCHAR(255) DEFAULT NULL,
  contract_type VARCHAR(512) DEFAULT NULL,
  fee DECIMAL(20, 8) DEFAULT NULL,
  sent_to_telegram TINYINT(1) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  network VARCHAR(50) NOT NULL,
  UNIQUE KEY uk_hash (hash),
  INDEX idx_pending_telegram (sent_to_telegram, created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- BalanceGuard — legacy wallet registry (BALANCEGUARD_WALLET_TABLE)
CREATE TABLE IF NOT EXISTS wallet_addresses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(50) NOT NULL UNIQUE COMMENT 'Wallet key, e.g. TRX-H, ETH-FEE',
  network VARCHAR(20) NOT NULL,
  address TEXT NOT NULL COMMENT 'AES-256-GCM encrypted (enc:v1:...)'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- BalanceGuard — legacy currency limits (BALANCEGUARD_LIMITS_TABLE)
CREATE TABLE IF NOT EXISTS currency_limits (
  id INT AUTO_INCREMENT PRIMARY KEY,
  currency VARCHAR(50) NOT NULL UNIQUE,
  limit_value DECIMAL(65, 18) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- BalanceGuard — custom monitors UI (BALANCEGUARD_MONITORS_TABLE)
CREATE TABLE IF NOT EXISTS balanceguard_monitors (
  id INT AUTO_INCREMENT PRIMARY KEY,
  label VARCHAR(80) NOT NULL,
  network VARCHAR(20) NOT NULL,
  address TEXT NOT NULL,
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

-- Optional test tables (Transacteller dev / staging)
CREATE TABLE IF NOT EXISTS transacteller_addresses_test (
  id INT AUTO_INCREMENT PRIMARY KEY,
  address VARCHAR(512) NOT NULL,
  network VARCHAR(50) NOT NULL,
  label VARCHAR(255) NOT NULL DEFAULT '',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_network (network),
  INDEX idx_address (address(191))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS transacteller_addressbook_test (
  id INT AUTO_INCREMENT PRIMARY KEY,
  address VARCHAR(512) NOT NULL UNIQUE,
  label VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

USE trondatabase;

-- USDT/Toman price history (USDT_TOMAN_PRICE_LOG_TABLE, default: usdt_toman_price_logs)
-- Written by services/usdt-toman poller (USDT_TOMAN_LOG_INTERVAL_MS).
CREATE TABLE IF NOT EXISTS usdt_toman_price_logs (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  captured_at DATETIME(3) NOT NULL,
  ReferenceMarket_mid DECIMAL(18,4) NULL,
  ReferenceMarket_best_buy DECIMAL(18,4) NULL,
  ReferenceMarket_best_sell DECIMAL(18,4) NULL,
  nobitex_mid DECIMAL(18,4) NULL,
  nobitex_best_buy DECIMAL(18,4) NULL,
  nobitex_best_sell DECIMAL(18,4) NULL,
  ramzinex_mid DECIMAL(18,4) NULL,
  ramzinex_best_buy DECIMAL(18,4) NULL,
  ramzinex_best_sell DECIMAL(18,4) NULL,
  wallex_mid DECIMAL(18,4) NULL,
  wallex_best_buy DECIMAL(18,4) NULL,
  wallex_best_sell DECIMAL(18,4) NULL,
  spread_percent DECIMAL(12,6) NULL,
  highest_exchange VARCHAR(32) NULL,
  lowest_exchange VARCHAR(32) NULL,
  INDEX idx_usdt_toman_captured (captured_at),
  INDEX idx_usdt_toman_highest (captured_at, highest_exchange),
  INDEX idx_usdt_toman_lowest (captured_at, lowest_exchange)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- -----------------------------------------------------------------------------
-- 2) EXDIFF DATABASE — set to your EXDIFF_DB_NAME (default: exdiff)
--    Can be same MySQL instance, different database.
-- -----------------------------------------------------------------------------
CREATE DATABASE IF NOT EXISTS exdiff
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE exdiff;

-- Exdiff sources (EXDIFF_SOURCES_TABLE)
CREATE TABLE IF NOT EXISTS sources (
  id VARCHAR(255) PRIMARY KEY,
  title VARCHAR(255),
  code VARCHAR(255),
  price_source VARCHAR(255),
  exchange_code VARCHAR(255),
  threshold DECIMAL(5, 2) DEFAULT NULL,
  sources_threshold DECIMAL(5, 2) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Exdiff excluded symbols (EXDIFF_EXCLUDED_SYMBOLS_TABLE)
CREATE TABLE IF NOT EXISTS exchange_excluded_symbols (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  exchange VARCHAR(32) NOT NULL,
  symbol VARCHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_exchange_symbol (exchange, symbol),
  KEY idx_exchange (exchange)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
