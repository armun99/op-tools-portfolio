-- One-time fix for existing balanceguard_monitors tables.
-- Safe to run on the production schema shown in phpMyAdmin.

ALTER TABLE balanceguard_monitors
  MODIFY COLUMN symbol VARCHAR(50) NOT NULL DEFAULT '';

UPDATE balanceguard_monitors
  SET threshold = limit_value
  WHERE (threshold IS NULL OR threshold = 0) AND limit_value IS NOT NULL AND limit_value > 0;

UPDATE balanceguard_monitors
  SET limit_value = threshold
  WHERE (limit_value IS NULL OR limit_value = 0) AND threshold IS NOT NULL AND threshold > 0;

UPDATE balanceguard_monitors
  SET poll_interval_ms = cycle_ms
  WHERE (poll_interval_ms IS NULL OR poll_interval_ms = 0) AND cycle_ms IS NOT NULL;

UPDATE balanceguard_monitors
  SET cycle_ms = poll_interval_ms
  WHERE (cycle_ms IS NULL OR cycle_ms = 0) AND poll_interval_ms IS NOT NULL;

UPDATE balanceguard_monitors
  SET enabled = is_active
  WHERE enabled IS NULL;

UPDATE balanceguard_monitors
  SET is_active = enabled
  WHERE is_active IS NULL;
