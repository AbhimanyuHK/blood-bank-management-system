-- V010: Explicit permission catalogue for organization, branch, membership and hospital administration.
-- This migration adds permission definitions only. It deliberately does NOT grant roles permissions.
-- Role grants must be applied only after the role-permission matrix is formally approved.
USE blood_bank;
INSERT INTO permissions (code,module,description) VALUES
('organization.read','organization','Read own organization profile'),
('organization.approve','organization','Approve or suspend an organization'),
('organization.members.read','organization','Read memberships in own organization'),
('organization.roles.read','organization','Read role catalogue and assignments'),
('hospital.department.manage','hospital','Manage departments in own hospital')
ON DUPLICATE KEY UPDATE module=VALUES(module),description=VALUES(description);
INSERT INTO schema_migrations (version,description,checksum,execution_time_ms)
VALUES ('V010','Core business permission catalogue',NULL,0);
