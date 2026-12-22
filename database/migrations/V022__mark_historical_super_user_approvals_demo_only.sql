-- V022: Reclassify historical approvals made under the development-only Super User policy.
-- These approvals must not be treated as clinical approvals after demo mode is disabled.
USE blood_bank;

UPDATE lab_test_runs
SET review_mode='DEMO'
WHERE reviewed_by_role_code='BLOOD_BANK_SUPER_USER';

UPDATE lab_test_catalog c
JOIN user_role_assignments ura
  ON ura.user_id=c.approved_by_user_id
 AND ura.organization_id=c.organization_id
 AND ura.revoked_at IS NULL
JOIN roles r ON r.id=ura.role_id AND r.code='BLOOD_BANK_SUPER_USER'
SET c.approval_mode='DEMO'
WHERE c.approved_by_user_id IS NOT NULL;

UPDATE component_test_results ctr
JOIN components cp ON cp.id=ctr.component_id
JOIN user_role_assignments ura
  ON ura.user_id=ctr.reviewed_by_user_id
 AND ura.organization_id=cp.organization_id
 AND (ura.branch_id IS NULL OR ura.branch_id=cp.branch_id)
 AND ura.revoked_at IS NULL
JOIN roles r ON r.id=ura.role_id AND r.code='BLOOD_BANK_SUPER_USER'
SET ctr.review_mode='DEMO',
    ctr.reviewed_by_role_code='BLOOD_BANK_SUPER_USER'
WHERE ctr.reviewed_by_user_id IS NOT NULL;

INSERT INTO schema_migrations (version,description,checksum,execution_time_ms)
VALUES ('V022','Mark historical Super User approvals as demo-only',NULL,0);
