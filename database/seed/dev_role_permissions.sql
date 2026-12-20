-- OPTIONAL DEVELOPMENT/TEST GRANTS ONLY.
-- Review ROLE_PERMISSION_MATRIX.md and obtain organizational approval before use.
-- This script is deliberately not called by the migration runner.
USE blood_bank;

-- Public users retain ownership-scoped access and do not receive administrative roles.
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id,p.id FROM roles r JOIN permissions p
WHERE
 (r.code='PLATFORM_SUPER_ADMIN' AND p.code IN ('platform.organizations.manage','platform.configuration.manage','organization.approve'))
 OR (r.code='BLOOD_BANK_ADMIN' AND p.code IN (
  'organization.read','organization.profile.manage','organization.members.read','organization.members.manage',
  'organization.roles.read','organization.roles.assign','branch.manage','donor.profile.read_scoped',
  'donor.appointment.manage_scoped','donor.assessment.record','donation.collection.record',
  'laboratory.sample.manage','laboratory.result.record','laboratory.result.review','component.process',
  'component.quarantine','inventory.read_scoped','inventory.location.manage','inventory.reserve',
  'inventory.adjust.request','inventory.adjust.approve','inventory.transfer.request','inventory.transfer.approve',
  'inventory.transfer.receive','request.review','request.approve','request.reject','issue.prepare',
  'issue.authorize','issue.record','dispatch.create','dispatch.record','delivery.confirm','audit.read_scoped','report.read_scoped'
 ))
 OR (r.code='BLOOD_BANK_STAFF' AND p.code IN ('donor.profile.read_scoped','donor.appointment.manage_scoped','donation.collection.record','laboratory.sample.manage','laboratory.result.record','inventory.read_scoped'))
 OR (r.code='DONOR_COORDINATOR' AND p.code IN ('donor.profile.read_scoped','donor.appointment.manage_scoped'))
 OR (r.code='MEDICAL_OFFICER' AND p.code IN ('donor.assessment.record','donor.assessment.approve','component.release.authorize','request.review','request.approve','request.reject','request.allocation.review','issue.authorize'))
 OR (r.code='LAB_TECHNICIAN' AND p.code IN ('laboratory.sample.manage','laboratory.result.record','laboratory.result.review','component.process'))
 OR (r.code='INVENTORY_MANAGER' AND p.code IN ('inventory.read_scoped','inventory.location.manage','inventory.reserve','inventory.adjust.request','inventory.adjust.approve','inventory.transfer.request','inventory.transfer.approve','inventory.transfer.receive'))
 OR (r.code='DISPATCH_STAFF' AND p.code IN ('issue.prepare','issue.record','dispatch.create','dispatch.record','delivery.confirm'))
 OR (r.code='COMPLIANCE_AUDITOR' AND p.code IN ('audit.read_scoped','report.read_scoped','inventory.read_scoped'))
 OR (r.code='HOSPITAL_ADMIN' AND p.code IN ('request.hospital.submit','request.hospital.read_scoped','organization.read','organization.members.read','organization.members.manage','organization.roles.read','organization.roles.assign','hospital.department.manage','integration.client.manage','integration.secret.rotate'))
 OR (r.code='HOSPITAL_COORDINATOR' AND p.code IN ('request.hospital.submit','request.hospital.read_scoped'))
 OR (r.code='DOCTOR' AND p.code IN ('request.hospital.submit','request.hospital.read_scoped'))
 OR (r.code='HOSPITAL_STAFF' AND p.code IN ('request.hospital.read_scoped'))
 OR (r.code='HOSPITAL_INVENTORY_STAFF' AND p.code IN ('request.hospital.read_scoped','delivery.confirm'))
 OR (r.code='HOSPITAL_STAFF' AND p.code='delivery.confirm');
