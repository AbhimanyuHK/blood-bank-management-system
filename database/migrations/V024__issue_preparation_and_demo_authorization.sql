-- V024: Separate issue preparation from authorization and mark demo issue decisions.
-- Existing issue authorization fields are preserved for historically authorized records.
USE blood_bank;

ALTER TABLE blood_issues
  ADD COLUMN prepared_by_user_id BIGINT UNSIGNED NULL AFTER status,
  ADD COLUMN prepared_at DATETIME(3) NULL AFTER prepared_by_user_id,
  ADD COLUMN authorization_mode VARCHAR(20) NULL AFTER prepared_at,
  MODIFY COLUMN authorized_by_user_id BIGINT UNSIGNED NULL,
  MODIFY COLUMN authorized_at DATETIME(3) NULL;

-- Preserve the old actor/time as preparation metadata for legacy PREPARED rows;
-- their former authorization fields are cleared because no authorization occurred.
UPDATE blood_issues
SET prepared_by_user_id=authorized_by_user_id,
    prepared_at=authorized_at,
    authorized_by_user_id=NULL,
    authorized_at=NULL,
    authorization_mode=NULL
WHERE status='PREPARED';

-- Historical AUTHORIZED/ISSUED rows retain their original authorizer and timestamp.
UPDATE blood_issues
SET authorization_mode='CLINICAL'
WHERE status IN ('AUTHORIZED','ISSUED') AND authorized_by_user_id IS NOT NULL;

ALTER TABLE blood_issues
  ADD KEY ix_blood_issues_preparer (prepared_by_user_id),
  ADD CONSTRAINT fk_blood_issues_preparer FOREIGN KEY (prepared_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  ADD CONSTRAINT chk_blood_issues_preparation CHECK (
    (prepared_by_user_id IS NULL AND prepared_at IS NULL) OR
    (prepared_by_user_id IS NOT NULL AND prepared_at IS NOT NULL)
  ),
  ADD CONSTRAINT chk_blood_issues_authorization CHECK (
    (status='PREPARED' AND authorized_by_user_id IS NULL AND authorized_at IS NULL AND authorization_mode IS NULL) OR
    (status IN ('AUTHORIZED','ISSUED') AND authorized_by_user_id IS NOT NULL AND authorized_at IS NOT NULL AND authorization_mode IN ('CLINICAL','DEMO')) OR
    (status IN ('CANCELLED','VOIDED'))
  );

INSERT INTO schema_migrations (version,description,checksum,execution_time_ms)
VALUES ('V024','Separate issue preparation and audited demo authorization',NULL,0);
