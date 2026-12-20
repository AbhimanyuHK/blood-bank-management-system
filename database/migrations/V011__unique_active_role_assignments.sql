-- V011: Enforce uniqueness for active role assignments at each organization/branch scope.
-- Revoked assignments remain in history and can be re-created.
-- MySQL DDL may implicitly commit; back up first and use forward repairs if interrupted.
USE blood_bank;
ALTER TABLE user_role_assignments
  ADD COLUMN active_org_scope_id BIGINT UNSIGNED
    GENERATED ALWAYS AS (COALESCE(organization_id, 0)) STORED,
  ADD COLUMN active_branch_scope_id BIGINT UNSIGNED
    GENERATED ALWAYS AS (COALESCE(branch_id, 0)) STORED,
  ADD COLUMN active_assignment_marker TINYINT UNSIGNED
    GENERATED ALWAYS AS (CASE WHEN revoked_at IS NULL THEN 1 ELSE NULL END) STORED,
  ADD UNIQUE KEY uq_user_role_assignments_active_scope
    (user_id, role_id, active_org_scope_id, active_branch_scope_id, active_assignment_marker);
INSERT INTO schema_migrations (version,description,checksum,execution_time_ms)
VALUES ('V011','Unique active role assignments by scope',NULL,0);
