-- V021: Persist explicit demo-mode markers for Super User approvals and releases.
-- Demo Super User mode is a deployment setting and is rejected by the API in production.
USE blood_bank;

ALTER TABLE lab_test_catalog
  ADD COLUMN approval_mode VARCHAR(20) NOT NULL DEFAULT 'CLINICAL' AFTER approval_reference;

ALTER TABLE lab_test_runs
  ADD COLUMN review_mode VARCHAR(20) NOT NULL DEFAULT 'INDEPENDENT' AFTER reviewed_by_role_code;

ALTER TABLE component_test_results
  ADD COLUMN reviewed_by_role_code VARCHAR(60) NULL AFTER reviewed_by_user_id,
  ADD COLUMN review_mode VARCHAR(20) NOT NULL DEFAULT 'INDEPENDENT' AFTER reviewed_by_role_code;

ALTER TABLE component_release_decisions
  ADD COLUMN decision_mode VARCHAR(20) NOT NULL DEFAULT 'CLINICAL' AFTER protocol_version;

INSERT INTO schema_migrations (version,description,checksum,execution_time_ms)
VALUES ('V021','Persist Demo Super User approval and release modes',NULL,0);
