-- V015: Dedicated clinical allocation review permission.
-- This permission is intentionally not assigned to general operations/admin roles by migrations.
USE blood_bank;

INSERT INTO permissions (code,module,description)
VALUES ('request.allocation.review','request','Record a qualified clinical allocation review for a specific request item')
ON DUPLICATE KEY UPDATE module=VALUES(module),description=VALUES(description);

INSERT INTO schema_migrations (version,description,checksum,execution_time_ms)
VALUES ('V015','Dedicated clinical allocation review permission',NULL,0);
