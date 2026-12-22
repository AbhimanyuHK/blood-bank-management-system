-- V017: Governed, organization-scoped laboratory catalogue and audit trail.
-- Real catalogue entries remain drafts until a different authorized clinical approver activates them.
-- Simulated entries are separately tagged and are filtered out of every production query.
USE blood_bank;

ALTER TABLE lab_test_catalog
  DROP CHECK chk_lab_test_catalog_status,
  DROP INDEX uq_lab_test_catalog_code_version,
  ADD COLUMN organization_id BIGINT UNSIGNED NULL AFTER id,
  ADD COLUMN catalogue_kind VARCHAR(16) NOT NULL DEFAULT 'REAL' AFTER protocol_version,
  ADD COLUMN created_by_user_id BIGINT UNSIGNED NULL AFTER catalogue_kind,
  ADD COLUMN submitted_at DATETIME(3) NULL AFTER created_by_user_id,
  ADD COLUMN approved_by_user_id BIGINT UNSIGNED NULL AFTER submitted_at,
  ADD COLUMN approved_at DATETIME(3) NULL AFTER approved_by_user_id,
  ADD COLUMN approval_reference VARCHAR(120) NULL AFTER approved_at,
  ADD KEY ix_lab_catalog_org_status (organization_id,status,active_from,active_to),
  ADD UNIQUE KEY uq_lab_catalog_org_code_version (organization_id,test_code,protocol_version),
  ADD CONSTRAINT fk_lab_catalog_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  ADD CONSTRAINT fk_lab_catalog_creator FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  ADD CONSTRAINT fk_lab_catalog_approver FOREIGN KEY (approved_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  ADD CONSTRAINT chk_lab_catalog_status CHECK (status IN ('DRAFT','SUBMITTED','ACTIVE','RETIRED')),
  ADD CONSTRAINT chk_lab_catalog_kind CHECK (catalogue_kind IN ('REAL','SIMULATED'));


-- Existing active rows have no approval provenance in the legacy schema. Require review again.
UPDATE lab_test_catalog SET status='DRAFT' WHERE status='ACTIVE';
ALTER TABLE lab_test_catalog
  ADD CONSTRAINT chk_lab_catalog_approval CHECK (
    (status <> 'ACTIVE' OR catalogue_kind='SIMULATED' OR
      (approved_by_user_id IS NOT NULL AND approved_at IS NOT NULL AND approval_reference IS NOT NULL))
  );

CREATE TABLE lab_test_catalog_audit (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  lab_test_catalog_id BIGINT UNSIGNED NOT NULL,
  organization_id BIGINT UNSIGNED NOT NULL,
  actor_user_id BIGINT UNSIGNED NOT NULL,
  action_code VARCHAR(32) NOT NULL,
  approval_reference VARCHAR(120) NULL,
  change_snapshot JSON NOT NULL,
  occurred_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_lab_catalog_audit_org_time (organization_id,occurred_at),
  KEY ix_lab_catalog_audit_catalog_time (lab_test_catalog_id,occurred_at),
  CONSTRAINT fk_lab_catalog_audit_catalog FOREIGN KEY (lab_test_catalog_id) REFERENCES lab_test_catalog(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_lab_catalog_audit_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_lab_catalog_audit_actor FOREIGN KEY (actor_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_lab_catalog_audit_action CHECK (action_code IN ('CREATED','UPDATED','SUBMITTED','APPROVED','RETIRED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO permissions (code,module,description) VALUES
('laboratory.catalog.manage','laboratory','Create and maintain organization-scoped laboratory catalogue drafts and submit them for approval'),
('laboratory.catalog.approve','laboratory','Independently approve and activate real laboratory catalogue entries')
ON DUPLICATE KEY UPDATE module=VALUES(module),description=VALUES(description);

INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id FROM roles r JOIN permissions p ON p.code='laboratory.catalog.manage'
WHERE r.code IN ('BLOOD_BANK_SUPER_USER','BLOOD_BANK_ADMIN');

INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id FROM roles r JOIN permissions p ON p.code='laboratory.catalog.approve'
WHERE r.code IN ('MEDICAL_OFFICER');

-- Clinical approvers can see the submitted catalogue queue as well as approve it.
INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.id,p.id FROM roles r JOIN permissions p ON p.code='laboratory.catalog.manage'
WHERE r.code='MEDICAL_OFFICER';

INSERT INTO schema_migrations (version,description,checksum,execution_time_ms)
VALUES ('V017','Governed organization-scoped laboratory test catalogue',NULL,0);
