-- V018: Record laboratory reviewer role and explicitly grant Super User review.
-- The reviewer must still be a different user from the test performer.
USE blood_bank;

ALTER TABLE lab_test_runs
  ADD COLUMN reviewed_by_role_code VARCHAR(60) NULL AFTER reviewed_by_user_id;

INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id
FROM roles r
JOIN permissions p ON p.code='laboratory.result.review'
WHERE r.code='BLOOD_BANK_SUPER_USER';

INSERT INTO schema_migrations (version,description,checksum,execution_time_ms)
VALUES ('V018','Record laboratory reviewer role and grant Super User review',NULL,0);
