-- Safe, additive schema improvements for monitoring-addresses.
-- Does NOT drop tables or data. Other projects sharing this DB are unaffected.
-- Run on trondatabase when ready: mysql -u ... trondatabase < db/improve-schema.sql

-- ---------------------------------------------------------------------------
-- 1. Address encryption: widen columns (no-op if already VARCHAR(512))
-- ---------------------------------------------------------------------------
ALTER TABLE TransactellerAddresses
    MODIFY address VARCHAR(512) NOT NULL;

ALTER TABLE addressbook
    MODIFY address VARCHAR(512) NOT NULL;

-- ---------------------------------------------------------------------------
-- 2. Telegram alert poller: faster lookups on hugetransfers1
--    (Skip if index already exists — MySQL will error harmlessly.)
-- ---------------------------------------------------------------------------
ALTER TABLE hugetransfers1
    ADD INDEX idx_pending_telegram (sent_to_telegram, created_at DESC);

-- ---------------------------------------------------------------------------
-- 3. Widen hash / address columns for encrypted transaction storage (enc:v1:...)
--    Re-run MODIFY safely; only expands column size.
-- ---------------------------------------------------------------------------
ALTER TABLE hugetransfers1
    MODIFY hash VARCHAR(512) NOT NULL,
    MODIFY `from` VARCHAR(512) NOT NULL,
    MODIFY `to` VARCHAR(512) NOT NULL,
    MODIFY contract_type VARCHAR(512) NULL;

ALTER TABLE btc MODIFY hash VARCHAR(512) NOT NULL, MODIFY `from` VARCHAR(512) NULL, MODIFY `to` VARCHAR(512) NULL;
ALTER TABLE doge MODIFY hash VARCHAR(512) NOT NULL, MODIFY `from` VARCHAR(512) NOT NULL, MODIFY `to` VARCHAR(512) NOT NULL;
ALTER TABLE ltc MODIFY hash VARCHAR(512) NOT NULL, MODIFY `from` VARCHAR(512) NOT NULL, MODIFY `to` VARCHAR(512) NOT NULL;
ALTER TABLE bch MODIFY hash VARCHAR(512) NOT NULL, MODIFY `from` VARCHAR(512) NULL, MODIFY `to` VARCHAR(512) NULL;
ALTER TABLE hwtron MODIFY hash VARCHAR(512) NOT NULL, MODIFY `from` VARCHAR(512) NULL, MODIFY `to` VARCHAR(512) NULL;
ALTER TABLE ethtransactions MODIFY hash VARCHAR(512) NULL, MODIFY fromAddress VARCHAR(512) NOT NULL, MODIFY toAddress VARCHAR(512) NOT NULL, MODIFY contractAddress VARCHAR(512) NULL;
ALTER TABLE bsctransactions MODIFY hash VARCHAR(512) NOT NULL, MODIFY fromAddress VARCHAR(512) NULL, MODIFY toAddress VARCHAR(512) NULL, MODIFY contractAddress VARCHAR(512) NULL;

-- ---------------------------------------------------------------------------
-- 4. Monitoring addresses: prevent duplicate network+address pairs
--    Only applies if no duplicates exist yet. Check first:
--    SELECT network, address, COUNT(*) FROM TransactellerAddresses GROUP BY network, address HAVING COUNT(*) > 1;
-- ---------------------------------------------------------------------------
-- ALTER TABLE TransactellerAddresses
--     ADD UNIQUE KEY uk_network_address (network, address);
