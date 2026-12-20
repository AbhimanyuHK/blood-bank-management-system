-- V004: Donations and collection
-- Requires V001-V003; MySQL 8.0.16+ with InnoDB.
-- Apply once after V003. DDL may implicitly commit; back up first.
USE blood_bank;

-- Add a composite parent key so a donation appointment must match both donor and branch.
ALTER TABLE donor_appointments
  ADD UNIQUE KEY uq_donor_appointments_id_donor_branch (id, donor_id, branch_id);

CREATE TABLE donations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  organization_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  donor_id BIGINT UNSIGNED NOT NULL,
  appointment_id BIGINT UNSIGNED NULL,
  donation_code VARCHAR(60) NOT NULL,
  donation_type VARCHAR(30) NOT NULL DEFAULT 'WHOLE_BLOOD',
  collected_at DATETIME(3) NOT NULL,
  collection_status VARCHAR(24) NOT NULL DEFAULT 'COLLECTED',
  collected_by_user_id BIGINT UNSIGNED NOT NULL,
  notes TEXT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_donations_public_id (public_id),
  UNIQUE KEY uq_donations_org_code (organization_id, donation_code),
  UNIQUE KEY uq_donations_id_org_branch (id, organization_id, branch_id),
  KEY ix_donations_donor_collected (donor_id, collected_at),
  KEY ix_donations_branch_collected (branch_id, collected_at),
  CONSTRAINT fk_donations_blood_bank FOREIGN KEY (organization_id)
    REFERENCES blood_banks(organization_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_donations_branch_org FOREIGN KEY (branch_id, organization_id)
    REFERENCES blood_bank_branches(id, organization_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_donations_donor FOREIGN KEY (donor_id)
    REFERENCES donors(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_donations_appointment_donor_branch FOREIGN KEY (appointment_id, donor_id, branch_id)
    REFERENCES donor_appointments(id, donor_id, branch_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_donations_collected_by FOREIGN KEY (collected_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_donations_type CHECK (donation_type IN ('WHOLE_BLOOD','APHERESIS','OTHER_APPROVED')),
  CONSTRAINT chk_donations_status CHECK (collection_status IN ('COLLECTED','STOPPED','VOIDED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE collected_units (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  donation_id BIGINT UNSIGNED NOT NULL,
  unit_code VARCHAR(80) NOT NULL,
  collected_volume_ml DECIMAL(8,2) NULL,
  anticoagulant_code VARCHAR(40) NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'QUARANTINED',
  quarantined_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_collected_units_public_id (public_id),
  UNIQUE KEY uq_collected_units_code (unit_code),
  UNIQUE KEY uq_collected_units_id_donation (id, donation_id),
  KEY ix_collected_units_donation_status (donation_id, status),
  CONSTRAINT fk_collected_units_donation FOREIGN KEY (donation_id)
    REFERENCES donations(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_collected_units_volume CHECK (collected_volume_ml IS NULL OR collected_volume_ml > 0),
  CONSTRAINT chk_collected_units_status CHECK (
    status IN ('QUARANTINED','PENDING_TESTING','PROCESSING','REJECTED','DISCARDED','RECALLED','CLOSED')
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO schema_migrations (version, description, checksum, execution_time_ms)
VALUES ('V004', 'Donations and collection', NULL, 0);
