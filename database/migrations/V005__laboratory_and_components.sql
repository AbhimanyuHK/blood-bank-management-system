-- V005: Laboratory testing, component processing and release decisions
-- Requires V001-V004; MySQL 8.0.16+ with InnoDB.
-- Clinical catalogues, protocols, test interpretation and release authority require qualified approval.
-- DDL may implicitly commit; back up first and use forward repairs if interrupted.
USE blood_bank;

CREATE TABLE lab_samples (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  collected_unit_id BIGINT UNSIGNED NOT NULL,
  sample_code VARCHAR(80) NOT NULL,
  sampled_at DATETIME(3) NOT NULL,
  collected_by_user_id BIGINT UNSIGNED NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'RECEIVED',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_lab_samples_public_id (public_id),
  UNIQUE KEY uq_lab_samples_code (sample_code),
  KEY ix_lab_samples_unit_time (collected_unit_id, sampled_at),
  CONSTRAINT fk_lab_samples_unit FOREIGN KEY (collected_unit_id)
    REFERENCES collected_units(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_lab_samples_collector FOREIGN KEY (collected_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_lab_samples_status CHECK (status IN ('RECEIVED','IN_TESTING','COMPLETED','REJECTED','CANCELLED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE lab_test_catalog (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  test_code VARCHAR(50) NOT NULL,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(1000) NULL,
  is_required BOOLEAN NOT NULL DEFAULT FALSE,
  active_from DATE NOT NULL,
  active_to DATE NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
  protocol_version VARCHAR(40) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_lab_test_catalog_code_version (test_code, protocol_version),
  KEY ix_lab_test_catalog_status_dates (status, active_from, active_to),
  CONSTRAINT chk_lab_test_catalog_dates CHECK (active_to IS NULL OR active_to >= active_from),
  CONSTRAINT chk_lab_test_catalog_status CHECK (status IN ('DRAFT','ACTIVE','RETIRED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE lab_test_runs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  lab_sample_id BIGINT UNSIGNED NOT NULL,
  test_catalog_id BIGINT UNSIGNED NOT NULL,
  run_reference VARCHAR(80) NOT NULL,
  performed_at DATETIME(3) NOT NULL,
  performed_by_user_id BIGINT UNSIGNED NOT NULL,
  result_code VARCHAR(40) NOT NULL,
  result_summary VARCHAR(500) NULL,
  instrument_reference VARCHAR(100) NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'COMPLETED',
  supersedes_run_id BIGINT UNSIGNED NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_lab_test_runs_reference (run_reference),
  KEY ix_lab_test_runs_sample_test_time (lab_sample_id, test_catalog_id, performed_at),
  KEY ix_lab_test_runs_performer (performed_by_user_id, performed_at),
  CONSTRAINT fk_lab_test_runs_sample FOREIGN KEY (lab_sample_id)
    REFERENCES lab_samples(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_lab_test_runs_catalog FOREIGN KEY (test_catalog_id)
    REFERENCES lab_test_catalog(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_lab_test_runs_performer FOREIGN KEY (performed_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_lab_test_runs_supersedes FOREIGN KEY (supersedes_run_id)
    REFERENCES lab_test_runs(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_lab_test_runs_status CHECK (status IN ('COMPLETED','INVALID','AMENDED','CANCELLED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE components (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  collected_unit_id BIGINT UNSIGNED NOT NULL,
  donation_id BIGINT UNSIGNED NOT NULL,
  organization_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  component_code VARCHAR(80) NOT NULL,
  component_type_code VARCHAR(40) NOT NULL,
  blood_group VARCHAR(3) NULL,
  rh_type VARCHAR(10) NULL,
  volume_ml DECIMAL(8,2) NULL,
  processed_at DATETIME(3) NULL,
  expires_at DATETIME(3) NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'QUARANTINED',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_components_public_id (public_id),
  UNIQUE KEY uq_components_code (component_code),
  UNIQUE KEY uq_components_id_org_branch (id, organization_id, branch_id),
  KEY ix_components_stock_selection (organization_id, branch_id, status, expires_at),
  KEY ix_components_collected_unit (collected_unit_id),
  CONSTRAINT fk_components_unit_donation FOREIGN KEY (collected_unit_id, donation_id)
    REFERENCES collected_units(id, donation_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_components_donation_scope FOREIGN KEY (donation_id, organization_id, branch_id)
    REFERENCES donations(id, organization_id, branch_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_components_blood_group CHECK (blood_group IS NULL OR blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  CONSTRAINT chk_components_volume CHECK (volume_ml IS NULL OR volume_ml > 0),
  CONSTRAINT chk_components_expiry CHECK (expires_at IS NULL OR processed_at IS NULL OR expires_at > processed_at),
  CONSTRAINT chk_components_status CHECK (
    status IN ('QUARANTINED','PROCESSING','RELEASED','REJECTED','DISCARDED','RECALLED','EXPIRED','RESERVED','ISSUED','TRANSFER_PENDING','IN_TRANSIT')
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE component_test_results (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  component_id BIGINT UNSIGNED NOT NULL,
  test_code VARCHAR(50) NOT NULL,
  result_code VARCHAR(40) NOT NULL,
  result_details JSON NULL,
  performed_at DATETIME(3) NOT NULL,
  performed_by_user_id BIGINT UNSIGNED NOT NULL,
  reviewed_by_user_id BIGINT UNSIGNED NULL,
  reviewed_at DATETIME(3) NULL,
  protocol_version VARCHAR(40) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_component_test_results_component_time (component_id, performed_at),
  CONSTRAINT fk_component_test_results_component FOREIGN KEY (component_id)
    REFERENCES components(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_component_test_results_performer FOREIGN KEY (performed_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_component_test_results_reviewer FOREIGN KEY (reviewed_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_component_test_results_review CHECK (
    (reviewed_by_user_id IS NULL AND reviewed_at IS NULL) OR
    (reviewed_by_user_id IS NOT NULL AND reviewed_at IS NOT NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE component_release_decisions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  component_id BIGINT UNSIGNED NOT NULL,
  decision VARCHAR(20) NOT NULL,
  decision_reason VARCHAR(500) NULL,
  decided_by_user_id BIGINT UNSIGNED NOT NULL,
  decided_at DATETIME(3) NOT NULL,
  protocol_version VARCHAR(40) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_component_release_decisions_component_time (component_id, decided_at),
  KEY ix_component_release_decisions_actor (decided_by_user_id, decided_at),
  CONSTRAINT fk_component_release_decisions_component FOREIGN KEY (component_id)
    REFERENCES components(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_component_release_decisions_actor FOREIGN KEY (decided_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_component_release_decisions_decision CHECK (decision IN ('RELEASE','REJECT','QUARANTINE'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO schema_migrations (version, description, checksum, execution_time_ms)
VALUES ('V005', 'Laboratory testing and components', NULL, 0);
