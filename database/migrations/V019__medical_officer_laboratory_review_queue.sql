-- V019: Give Medical Officers access to the scoped laboratory review queue.
-- They may review results but are not granted sample registration or test-entry permission.
USE blood_bank;

INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id
FROM roles r
JOIN permissions p ON p.code IN ('laboratory.sample.manage','laboratory.result.review')
WHERE r.code='MEDICAL_OFFICER';

INSERT INTO schema_migrations (version,description,checksum,execution_time_ms)
VALUES ('V019','Grant Medical Officer access to laboratory review queue',NULL,0);
