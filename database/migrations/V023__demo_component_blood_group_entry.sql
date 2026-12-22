-- V023: Audited, explicitly non-clinical blood-group entry for demo workflow only.
-- This does not establish a clinical blood group and must never be used for patient allocation.
USE blood_bank;

CREATE TABLE component_blood_group_verifications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  component_id BIGINT UNSIGNED NOT NULL,
  blood_group VARCHAR(3) NOT NULL,
  verification_mode VARCHAR(20) NOT NULL,
  evidence_reference VARCHAR(120) NOT NULL,
  verified_by_user_id BIGINT UNSIGNED NOT NULL,
  verified_at DATETIME(3) NOT NULL,
  notes VARCHAR(500) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_component_blood_group_verifications_public_id (public_id),
  KEY ix_component_blood_group_verifications_component_time (component_id, verified_at),
  CONSTRAINT fk_component_blood_group_verifications_component FOREIGN KEY (component_id)
    REFERENCES components(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_component_blood_group_verifications_actor FOREIGN KEY (verified_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_component_blood_group_verifications_group CHECK (blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  CONSTRAINT chk_component_blood_group_verifications_mode CHECK (verification_mode IN ('DEMO'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO schema_migrations (version,description,checksum,execution_time_ms)
VALUES ('V023','Audited demo-only component blood-group entry',NULL,0);
