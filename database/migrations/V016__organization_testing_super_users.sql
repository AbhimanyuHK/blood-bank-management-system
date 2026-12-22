-- V016: Organization-scoped super-user roles for development/testing.
-- These roles never grant platform access and are scoped by organization membership.
USE blood_bank;

INSERT INTO roles (code,name,scope_type,description) VALUES
('BLOOD_BANK_SUPER_USER','Blood Bank Super User','ORGANIZATION','Development/testing operator with blood-bank-only operational permissions.'),
('HOSPITAL_SUPER_USER','Hospital Super User','ORGANIZATION','Development/testing operator with hospital-only administrative and operational permissions.')
ON DUPLICATE KEY UPDATE name=VALUES(name),description=VALUES(description),is_active=TRUE;

-- Blood bank super user: blood-bank workflow and administration permissions only.
INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id
FROM roles r
JOIN permissions p ON p.code IN (
 'organization.read','organization.profile.manage','organization.members.read','organization.members.manage',
 'organization.roles.read','organization.roles.assign','branch.manage',
 'donor.profile.read_scoped','donor.appointment.manage_scoped','donor.assessment.record','donor.assessment.approve',
 'donation.collection.record','laboratory.sample.manage','laboratory.result.record','laboratory.result.review',
 'component.process','component.release.authorize','component.quarantine','component.recall',
 'inventory.read_scoped','inventory.location.manage','inventory.reserve','inventory.adjust.request',
 'inventory.adjust.approve','inventory.transfer.request','inventory.transfer.approve','inventory.transfer.receive',
 'request.review','request.approve','request.reject','request.allocation.review',
 'issue.prepare','issue.authorize','issue.record','dispatch.create','dispatch.record','delivery.confirm',
 'audit.read_scoped','report.read_scoped'
)
WHERE r.code='BLOOD_BANK_SUPER_USER';

-- Hospital super user: hospital administration, request and receipt/integration permissions only.
INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id
FROM roles r
JOIN permissions p ON p.code IN (
 'organization.read','organization.profile.manage','organization.members.read','organization.members.manage',
 'organization.roles.read','organization.roles.assign','hospital.department.manage',
 'request.hospital.submit','request.hospital.read_scoped','delivery.confirm',
 'integration.client.manage','integration.secret.rotate','audit.read_scoped','report.read_scoped'
)
WHERE r.code='HOSPITAL_SUPER_USER';

INSERT INTO schema_migrations (version,description,checksum,execution_time_ms)
VALUES ('V016','Organization-scoped testing super-user roles',NULL,0);
