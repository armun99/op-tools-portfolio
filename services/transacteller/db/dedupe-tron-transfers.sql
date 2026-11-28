-- Remove duplicate Tron transfer rows, then enforce uniqueness.
-- Run once on trondatabase when ready:
--   mysql -u ... trondatabase < db/dedupe-tron-transfers.sql
--
-- TRX table: keep one row per (hash, contract_type) so FeeContract + TransferContract coexist.
-- Token table: keep oldest row per hash.

DELETE FROM transacteller_tron_trx_transfers
WHERE id NOT IN (
    SELECT id FROM (
        SELECT MIN(id) AS id
        FROM transacteller_tron_trx_transfers
        GROUP BY hash, COALESCE(contract_type, '')
    ) AS keep_rows
);

DELETE FROM transacteller_tron_token_transfers
WHERE id NOT IN (
    SELECT id FROM (
        SELECT MIN(id) AS id FROM transacteller_tron_token_transfers GROUP BY hash
    ) AS keep_rows
);

-- Prefer compound unique for TRX (FeeContract shares hash with TransferContract).
-- Drop legacy hash-only unique if present, then add compound key.
-- Skip errors on re-run if index already matches.

-- ALTER TABLE transacteller_tron_trx_transfers DROP INDEX uk_hash;
-- ALTER TABLE transacteller_tron_trx_transfers
--     ADD UNIQUE KEY uk_hash_contract (hash(191), contract_type(64));

ALTER TABLE transacteller_tron_token_transfers
    ADD UNIQUE KEY uk_hash (hash);
