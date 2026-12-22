-- V025: Distinguish dispatch preparation from physical dispatch hand-off.
-- Preserve historical dispatcher identities and migrate PREPARED rows without claiming dispatch occurred.
USE blood_bank;

ALTER TABLE dispatches
  ADD COLUMN prepared_by_user_id BIGINT UNSIGNED NULL AFTER status,
  ADD COLUMN prepared_at DATETIME(3) NULL AFTER prepared_by_user_id,
  MODIFY COLUMN dispatched_by_user_id BIGINT UNSIGNED NULL;

UPDATE dispatches
SET prepared_by_user_id=dispatched_by_user_id,
    prepared_at=created_at,
    dispatched_by_user_id=NULL
WHERE status='PREPARED';

ALTER TABLE dispatches
  ADD KEY ix_dispatches_preparer (prepared_by_user_id),
  ADD CONSTRAINT fk_dispatches_preparer FOREIGN KEY (prepared_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  ADD CONSTRAINT chk_dispatches_preparation CHECK (
    (prepared_by_user_id IS NULL AND prepared_at IS NULL) OR
    (prepared_by_user_id IS NOT NULL AND prepared_at IS NOT NULL)
  ),
  ADD CONSTRAINT chk_dispatches_actor_state CHECK (
    (status='PREPARED' AND dispatched_by_user_id IS NULL) OR
    (status IN ('DISPATCHED','IN_TRANSIT','DELIVERED','RETURNED') AND dispatched_by_user_id IS NOT NULL) OR
    status='CANCELLED'
  );

INSERT INTO schema_migrations (version,description,checksum,execution_time_ms)
VALUES ('V025','Separate dispatch preparation from dispatch hand-off',NULL,0);
