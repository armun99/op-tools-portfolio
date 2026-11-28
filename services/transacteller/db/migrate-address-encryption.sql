-- Widen address columns before storing encrypted values.
-- Safe to re-run. Does not drop or rename any tables.
ALTER TABLE TransactellerAddresses
    MODIFY address VARCHAR(512) NOT NULL;

ALTER TABLE addressbook
    MODIFY address VARCHAR(512) NOT NULL;

-- Optional index for Telegram poller (see db/improve-schema.sql)
