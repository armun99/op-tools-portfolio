-- Tron monitoring tables (native TRX vs TRC20 tokens)
-- Run once on trondatabase, then optional migration from legacy tables.

CREATE TABLE IF NOT EXISTS `transacteller_tron_trx_transfers` (
  `id` int NOT NULL AUTO_INCREMENT,
  `hash` varchar(512) NOT NULL,
  `amount` decimal(20,5) DEFAULT NULL,
  `from` varchar(512) DEFAULT NULL,
  `to` varchar(512) DEFAULT NULL,
  `contract_type` varchar(255) DEFAULT NULL COMMENT 'TronScan contract type e.g. FeeContract, TransferContract',
  `sent_to_telegram` tinyint(1) DEFAULT '0',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_hash_contract` (`hash`(191), `contract_type`(64)),
  KEY `idx_created_at` (`created_at`),
  KEY `idx_from_contract` (`from`(191), `contract_type`(64))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `transacteller_tron_token_transfers` (
  `id` int NOT NULL AUTO_INCREMENT,
  `hash` varchar(512) NOT NULL,
  `amount` decimal(20,5) DEFAULT NULL,
  `from` varchar(512) DEFAULT NULL,
  `to` varchar(512) DEFAULT NULL,
  `token_symbol` varchar(32) DEFAULT NULL COMMENT 'e.g. USDT',
  `token_contract` varchar(128) DEFAULT NULL COMMENT 'TRC20 contract address',
  `sent_to_telegram` tinyint(1) DEFAULT '0',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_hash` (`hash`),
  KEY `idx_created_at` (`created_at`),
  KEY `idx_token_contract` (`token_contract`(64))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Optional: copy existing data from legacy tables
-- INSERT INTO transacteller_tron_trx_transfers (hash, amount, `from`, `to`, contract_type, sent_to_telegram, created_at)
-- SELECT hash, amount, `from`, `to`, contract_type, sent_to_telegram, created_at FROM hwtron;

-- INSERT INTO transacteller_tron_token_transfers (hash, amount, `from`, `to`, token_symbol, token_contract, sent_to_telegram, created_at)
-- SELECT hash, amount, `from`, `to`, 'USDT', contract_id, sent_to_telegram, timestamp FROM usdttransactions;
