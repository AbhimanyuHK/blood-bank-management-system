-- V020: Grant Blood Bank Super Users catalogue approval in development/test.
-- The API additionally enforces the environment restriction; production remains Medical-Officer-only.
USE blood_bank;

INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id
FROM roles r
JOIN permissions p ON p.code='laboratory.catalog.approve'
WHERE r.code='BLOOD_BANK_SUPER_USER';

INSERT INTO schema_migrations (version,description,checksum,execution_time_ms)
VALUES ('V020','Grant Super User test-mode laboratory catalogue approval',NULL,0);
