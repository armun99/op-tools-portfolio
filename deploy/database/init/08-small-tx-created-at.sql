-- Add created_at to small-tx tables (SOL, DOGE, LTC, AVAX, SONIC/ftmtransfers).
-- Safe to re-run.
--
-- Production: select `trondatabase`, run this in phpMyAdmin.
-- Creates `ftmtransfers` if missing (Sonic small txs); other tables only ALTER if they exist.

-- Helper pattern: only ALTER when table exists and column is missing.

-- doge
SET @tbl := (
  SELECT COUNT(*) FROM information_schema.TABLES
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'doge'
);
SET @col := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'doge' AND COLUMN_NAME = 'created_at'
);
SET @sql := IF(
  @tbl > 0 AND @col = 0,
  'ALTER TABLE `doge` ADD COLUMN `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP, ADD INDEX `idx_doge_created_at` (`created_at`)',
  'SELECT IF(@tbl = 0, ''skip: doge missing'', ''skip: doge.created_at ok'') AS info'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ltc
SET @tbl := (
  SELECT COUNT(*) FROM information_schema.TABLES
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ltc'
);
SET @col := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ltc' AND COLUMN_NAME = 'created_at'
);
SET @sql := IF(
  @tbl > 0 AND @col = 0,
  'ALTER TABLE `ltc` ADD COLUMN `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP, ADD INDEX `idx_ltc_created_at` (`created_at`)',
  'SELECT IF(@tbl = 0, ''skip: ltc missing'', ''skip: ltc.created_at ok'') AS info'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- avax
SET @tbl := (
  SELECT COUNT(*) FROM information_schema.TABLES
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'avax'
);
SET @col := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'avax' AND COLUMN_NAME = 'created_at'
);
SET @sql := IF(
  @tbl > 0 AND @col = 0,
  'ALTER TABLE `avax` ADD COLUMN `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP, ADD INDEX `idx_avax_created_at` (`created_at`)',
  'SELECT IF(@tbl = 0, ''skip: avax missing'', ''skip: avax.created_at ok'') AS info'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- SOL
SET @tbl := (
  SELECT COUNT(*) FROM information_schema.TABLES
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'SOL'
);
SET @col := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'SOL' AND COLUMN_NAME = 'created_at'
);
SET @sql := IF(
  @tbl > 0 AND @col = 0,
  'ALTER TABLE `SOL` ADD COLUMN `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP, ADD INDEX `idx_sol_created_at` (`created_at`)',
  'SELECT IF(@tbl = 0, ''skip: SOL missing'', ''skip: SOL.created_at ok'') AS info'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ftmtransfers (SONIC): create if missing, else add created_at if needed
CREATE TABLE IF NOT EXISTS `ftmtransfers` (
  `id` int NOT NULL AUTO_INCREMENT,
  `hash` varchar(255) NOT NULL,
  `amount` decimal(18,6) DEFAULT NULL,
  `from` varchar(255) DEFAULT NULL,
  `to` varchar(255) DEFAULT NULL,
  `tokenSymbol` varchar(255) DEFAULT NULL,
  `contract_type` varchar(255) DEFAULT NULL,
  `fee` decimal(20,12) DEFAULT NULL,
  `network` varchar(255) DEFAULT NULL,
  `type` varchar(10) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `hash` (`hash`),
  KEY `idx_ftmtransfers_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

SET @col := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ftmtransfers' AND COLUMN_NAME = 'created_at'
);
SET @sql := IF(
  @col = 0,
  'ALTER TABLE `ftmtransfers` ADD COLUMN `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP, ADD INDEX `idx_ftmtransfers_created_at` (`created_at`)',
  'SELECT ''skip: ftmtransfers.created_at ok'' AS info'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
