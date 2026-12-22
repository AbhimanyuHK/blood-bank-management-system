USE blood_bank;
-- Development/test fixtures only. @demo_password_hash is set by seed-demo-data.js.
INSERT INTO users (public_id,email,full_name,account_status,email_verified_at) VALUES
(UUID(),'platform.admin@bloodbank.test','Demo Platform Administrator','ACTIVE',UTC_TIMESTAMP(3)),
(UUID(),'bb.superuser@bloodbank.test','Demo Blood Bank Super User','ACTIVE',UTC_TIMESTAMP(3)),
(UUID(),'hospital.superuser@bloodbank.test','Demo Hospital Super User','ACTIVE',UTC_TIMESTAMP(3)),
(UUID(),'bb.admin@bloodbank.test','Demo Blood Bank Administrator','ACTIVE',UTC_TIMESTAMP(3)),
(UUID(),'bb.staff@bloodbank.test','Demo Blood Bank Staff','ACTIVE',UTC_TIMESTAMP(3)),
(UUID(),'donor.coordinator@bloodbank.test','Demo Donor Coordinator','ACTIVE',UTC_TIMESTAMP(3)),
(UUID(),'medical.officer@bloodbank.test','Demo Medical Officer','ACTIVE',UTC_TIMESTAMP(3)),
(UUID(),'lab.tech@bloodbank.test','Demo Laboratory Technician','ACTIVE',UTC_TIMESTAMP(3)),
(UUID(),'inventory.manager@bloodbank.test','Demo Inventory Manager','ACTIVE',UTC_TIMESTAMP(3)),
(UUID(),'dispatch.staff@bloodbank.test','Demo Dispatch Staff','ACTIVE',UTC_TIMESTAMP(3)),
(UUID(),'compliance@bloodbank.test','Demo Compliance Auditor','ACTIVE',UTC_TIMESTAMP(3)),
(UUID(),'hospital.admin@bloodbank.test','Demo Hospital Administrator','ACTIVE',UTC_TIMESTAMP(3)),
(UUID(),'hospital.coordinator@bloodbank.test','Demo Hospital Coordinator','ACTIVE',UTC_TIMESTAMP(3)),
(UUID(),'doctor@bloodbank.test','Demo Doctor','ACTIVE',UTC_TIMESTAMP(3)),
(UUID(),'hospital.staff@bloodbank.test','Demo Hospital Staff','ACTIVE',UTC_TIMESTAMP(3)),
(UUID(),'donor.one@bloodbank.test','Demo Donor One','ACTIVE',UTC_TIMESTAMP(3)),
(UUID(),'requester@bloodbank.test','Demo Public Requester','ACTIVE',UTC_TIMESTAMP(3))
ON DUPLICATE KEY UPDATE full_name=VALUES(full_name),account_status='ACTIVE',email_verified_at=COALESCE(email_verified_at,UTC_TIMESTAMP(3));
INSERT INTO user_credentials(user_id,credential_type,credential_hash)
SELECT id,'PASSWORD',@demo_password_hash FROM users WHERE email LIKE '%@bloodbank.test'
ON DUPLICATE KEY UPDATE credential_hash=VALUES(credential_hash),revoked_at=NULL;

INSERT INTO organizations(public_id,organization_type,legal_name,display_name,registration_number,status,email,city,state_or_region,country_code,timezone) VALUES
('10000000-0000-4000-8000-000000000001','BLOOD_BANK','Demo Blood Bank Foundation','Demo Blood Bank','DEMO-BB-001','ACTIVE','contact@demo-bloodbank.test','Bengaluru','Karnataka','IN','Asia/Kolkata'),
('10000000-0000-4000-8000-000000000002','HOSPITAL','Demo General Hospital','Demo General Hospital','DEMO-HOSP-001','ACTIVE','contact@demo-hospital.test','Bengaluru','Karnataka','IN','Asia/Kolkata')
ON DUPLICATE KEY UPDATE display_name=VALUES(display_name),status='ACTIVE';
INSERT INTO blood_banks(organization_id,license_number) SELECT id,'DEMO-LICENSE-BB-001' FROM organizations WHERE registration_number='DEMO-BB-001' ON DUPLICATE KEY UPDATE license_number=VALUES(license_number);
INSERT INTO blood_bank_branches(public_id,organization_id,branch_code,name,city,state_or_region,postal_code,country_code,timezone,status)
SELECT '10000000-0000-4000-8000-000000000011',id,'DEMO-HQ','Demo Blood Bank - Main Branch','Bengaluru','Karnataka','560001','IN','Asia/Kolkata','ACTIVE' FROM organizations WHERE registration_number='DEMO-BB-001'
ON DUPLICATE KEY UPDATE name=VALUES(name),status='ACTIVE';
INSERT INTO hospitals(organization_id,facility_code,facility_type,license_number)
SELECT id,'DEMO-GENERAL','GENERAL','DEMO-LICENSE-HOSP-001' FROM organizations WHERE registration_number='DEMO-HOSP-001'
ON DUPLICATE KEY UPDATE facility_code=VALUES(facility_code);
INSERT INTO hospital_departments(public_id,hospital_id,department_code,name,status)
SELECT '10000000-0000-4000-8000-000000000021',organization_id,'DEMO-ER','Emergency Department','ACTIVE' FROM hospitals WHERE facility_code='DEMO-GENERAL'
ON DUPLICATE KEY UPDATE name=VALUES(name),status='ACTIVE';

INSERT INTO organization_memberships(organization_id,user_id,membership_status,joined_at)
SELECT o.id,u.id,'ACTIVE',UTC_TIMESTAMP(3) FROM organizations o JOIN users u
WHERE (o.registration_number='DEMO-BB-001' AND u.email IN ('bb.admin@bloodbank.test','bb.staff@bloodbank.test','donor.coordinator@bloodbank.test','medical.officer@bloodbank.test','lab.tech@bloodbank.test','inventory.manager@bloodbank.test','dispatch.staff@bloodbank.test','compliance@bloodbank.test','bb.superuser@bloodbank.test'))
OR (o.registration_number='DEMO-HOSP-001' AND u.email IN ('hospital.admin@bloodbank.test','hospital.coordinator@bloodbank.test','doctor@bloodbank.test','hospital.staff@bloodbank.test','hospital.superuser@bloodbank.test'))
ON DUPLICATE KEY UPDATE membership_status='ACTIVE',joined_at=COALESCE(joined_at,UTC_TIMESTAMP(3)),ended_at=NULL;

INSERT INTO user_role_assignments(user_id,role_id,organization_id,branch_id,assigned_by_user_id)
SELECT u.id,r.id,CASE WHEN r.scope_type='PLATFORM' THEN NULL ELSE o.id END,
CASE WHEN r.scope_type='PLATFORM' OR o.registration_number='DEMO-HOSP-001' THEN NULL ELSE b.id END,p.id
FROM (
SELECT 'platform.admin@bloodbank.test' email,'PLATFORM_SUPER_ADMIN' rc,'DEMO-BB-001' oc UNION ALL
SELECT 'bb.superuser@bloodbank.test','BLOOD_BANK_SUPER_USER','DEMO-BB-001' UNION ALL
SELECT 'hospital.superuser@bloodbank.test','HOSPITAL_SUPER_USER','DEMO-HOSP-001' UNION ALL
SELECT 'bb.admin@bloodbank.test','BLOOD_BANK_ADMIN','DEMO-BB-001' UNION ALL
SELECT 'bb.staff@bloodbank.test','BLOOD_BANK_STAFF','DEMO-BB-001' UNION ALL
SELECT 'donor.coordinator@bloodbank.test','DONOR_COORDINATOR','DEMO-BB-001' UNION ALL
SELECT 'medical.officer@bloodbank.test','MEDICAL_OFFICER','DEMO-BB-001' UNION ALL
SELECT 'lab.tech@bloodbank.test','LAB_TECHNICIAN','DEMO-BB-001' UNION ALL
SELECT 'inventory.manager@bloodbank.test','INVENTORY_MANAGER','DEMO-BB-001' UNION ALL
SELECT 'dispatch.staff@bloodbank.test','DISPATCH_STAFF','DEMO-BB-001' UNION ALL
SELECT 'compliance@bloodbank.test','COMPLIANCE_AUDITOR','DEMO-BB-001' UNION ALL
SELECT 'hospital.admin@bloodbank.test','HOSPITAL_ADMIN','DEMO-HOSP-001' UNION ALL
SELECT 'hospital.coordinator@bloodbank.test','HOSPITAL_COORDINATOR','DEMO-HOSP-001' UNION ALL
SELECT 'doctor@bloodbank.test','DOCTOR','DEMO-HOSP-001' UNION ALL
SELECT 'hospital.staff@bloodbank.test','HOSPITAL_STAFF','DEMO-HOSP-001'
) x JOIN users u ON u.email=x.email JOIN roles r ON r.code=x.rc
LEFT JOIN organizations o ON o.registration_number=x.oc
LEFT JOIN blood_bank_branches b ON b.organization_id=o.id AND b.branch_code='DEMO-HQ'
JOIN users p ON p.email='platform.admin@bloodbank.test'
WHERE NOT EXISTS(SELECT 1 FROM user_role_assignments a WHERE a.user_id=u.id AND a.role_id=r.id AND a.organization_id <=> (CASE WHEN r.scope_type='PLATFORM' THEN NULL ELSE o.id END) AND a.branch_id <=> (CASE WHEN r.scope_type='PLATFORM' OR o.registration_number='DEMO-HOSP-001' THEN NULL ELSE b.id END) AND a.revoked_at IS NULL);

INSERT INTO donors(public_id,user_id,blood_group,blood_group_source,donor_status,preferred_contact_method)
SELECT '10000000-0000-4000-8000-000000000031',id,NULL,'UNKNOWN','POTENTIAL','EMAIL' FROM users WHERE email='donor.one@bloodbank.test'
ON DUPLICATE KEY UPDATE donor_status='POTENTIAL';

-- Grants limited to catalogue entries present in V001; no clinical release permission is granted.
INSERT IGNORE INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r JOIN permissions p WHERE
(r.code='PLATFORM_SUPER_ADMIN' AND p.code IN ('platform.organizations.manage','platform.configuration.manage')) OR
(r.code='BLOOD_BANK_ADMIN' AND p.code IN ('organization.profile.manage','organization.members.manage','organization.roles.assign','branch.manage','donor.profile.read_scoped','donor.appointment.manage_scoped','donor.assessment.record','donation.collection.record','laboratory.sample.manage','laboratory.result.record','laboratory.result.review','component.process','component.quarantine','inventory.read_scoped','inventory.location.manage','inventory.reserve','inventory.adjust.request','inventory.adjust.approve','inventory.transfer.request','inventory.transfer.approve','inventory.transfer.receive','request.review','request.approve','request.reject','issue.prepare','issue.authorize','issue.record','dispatch.create','dispatch.record','delivery.confirm','audit.read_scoped','report.read_scoped')) OR
(r.code='BLOOD_BANK_STAFF' AND p.code IN ('donor.profile.read_scoped','donor.appointment.manage_scoped','donation.collection.record','laboratory.sample.manage','laboratory.result.record','inventory.read_scoped')) OR
(r.code='DONOR_COORDINATOR' AND p.code IN ('donor.profile.read_scoped','donor.appointment.manage_scoped')) OR
(r.code='MEDICAL_OFFICER' AND p.code IN ('donor.assessment.record','donor.assessment.approve','request.review','request.approve','request.reject')) OR
(r.code='LAB_TECHNICIAN' AND p.code IN ('laboratory.sample.manage','laboratory.result.record','laboratory.result.review','component.process')) OR
(r.code='INVENTORY_MANAGER' AND p.code IN ('inventory.read_scoped','inventory.location.manage','inventory.reserve','inventory.adjust.request','inventory.adjust.approve','inventory.transfer.request','inventory.transfer.approve','inventory.transfer.receive')) OR
(r.code='DISPATCH_STAFF' AND p.code IN ('issue.prepare','issue.record','dispatch.create','dispatch.record','delivery.confirm')) OR
(r.code='COMPLIANCE_AUDITOR' AND p.code IN ('audit.read_scoped','report.read_scoped','inventory.read_scoped')) OR
(r.code='HOSPITAL_ADMIN' AND p.code IN ('request.hospital.submit','request.hospital.read_scoped','organization.members.manage','organization.roles.assign')) OR
(r.code IN ('HOSPITAL_COORDINATOR','DOCTOR') AND p.code IN ('request.hospital.submit','request.hospital.read_scoped')) OR
(r.code='HOSPITAL_STAFF' AND p.code='request.hospital.read_scoped');
SELECT COUNT(*) AS demo_users FROM users WHERE email LIKE '%@bloodbank.test';
