-- V013: Public identifiers for operational resources.
-- Adds externally safe UUIDs to tables whose initial schema used internal numeric IDs.
-- MySQL DDL may implicitly commit; back up before applying.
USE blood_bank;

ALTER TABLE inventory_locations ADD COLUMN public_id CHAR(36) NULL AFTER id;
UPDATE inventory_locations SET public_id=UUID() WHERE public_id IS NULL;
ALTER TABLE inventory_locations
  MODIFY public_id CHAR(36) NOT NULL,
  ADD UNIQUE KEY uq_inventory_locations_public_id (public_id);

ALTER TABLE lab_test_runs ADD COLUMN public_id CHAR(36) NULL AFTER id;
UPDATE lab_test_runs SET public_id=UUID() WHERE public_id IS NULL;
ALTER TABLE lab_test_runs
  MODIFY public_id CHAR(36) NOT NULL,
  ADD UNIQUE KEY uq_lab_test_runs_public_id (public_id);

ALTER TABLE component_test_results ADD COLUMN public_id CHAR(36) NULL AFTER id;
UPDATE component_test_results SET public_id=UUID() WHERE public_id IS NULL;
ALTER TABLE component_test_results
  MODIFY public_id CHAR(36) NOT NULL,
  ADD UNIQUE KEY uq_component_test_results_public_id (public_id);

INSERT INTO schema_migrations (version, description, checksum, execution_time_ms)
VALUES ('V013', 'Public identifiers for operational resources', NULL, 0);
