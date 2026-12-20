-- V012: Independent laboratory result review audit fields.
-- MySQL DDL may implicitly commit; back up before applying.
USE blood_bank;

ALTER TABLE lab_test_runs
  ADD COLUMN reviewed_by_user_id BIGINT UNSIGNED NULL AFTER supersedes_run_id,
  ADD COLUMN reviewed_at DATETIME(3) NULL AFTER reviewed_by_user_id,
  ADD COLUMN review_notes VARCHAR(1000) NULL AFTER reviewed_at,
  ADD KEY ix_lab_test_runs_reviewer (reviewed_by_user_id, reviewed_at),
  ADD CONSTRAINT fk_lab_test_runs_reviewer FOREIGN KEY (reviewed_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  ADD CONSTRAINT chk_lab_test_runs_review_pair CHECK (
    (reviewed_by_user_id IS NULL AND reviewed_at IS NULL) OR
    (reviewed_by_user_id IS NOT NULL AND reviewed_at IS NOT NULL)
  );

ALTER TABLE component_test_results
  ADD COLUMN review_decision VARCHAR(20) NULL AFTER reviewed_at,
  ADD CONSTRAINT chk_component_test_results_review_decision CHECK (
    (reviewed_by_user_id IS NULL AND review_decision IS NULL) OR
    (reviewed_by_user_id IS NOT NULL AND review_decision IN ('ACCEPT','REJECT'))
  );

INSERT INTO schema_migrations (version, description, checksum, execution_time_ms)
VALUES ('V012', 'Independent laboratory result review audit fields', NULL, 0);
