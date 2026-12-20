-- V003: Donors and appointments
-- Requires V001 and V002; MySQL 8.0.16+ with InnoDB.
-- Apply once, after V002__organizations_and_facilities.sql.
-- MySQL DDL may implicitly commit. Back up first; use forward repairs if interrupted.
USE blood_bank;

CREATE TABLE donors (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  date_of_birth DATE NULL,
  sex_or_gender VARCHAR(30) NULL,
  blood_group VARCHAR(3) NULL,
  blood_group_source VARCHAR(20) NOT NULL DEFAULT 'UNKNOWN',
  donor_status VARCHAR(24) NOT NULL DEFAULT 'POTENTIAL',
  preferred_contact_method VARCHAR(20) NOT NULL DEFAULT 'EMAIL',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_donors_public_id (public_id),
  UNIQUE KEY uq_donors_user_id (user_id),
  KEY ix_donors_status_created (donor_status, created_at),
  CONSTRAINT fk_donors_user FOREIGN KEY (user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_donors_blood_group CHECK (
    blood_group IS NULL OR blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')
  ),
  CONSTRAINT chk_donors_blood_group_source CHECK (
    blood_group_source IN ('UNKNOWN','SELF_REPORTED','VERIFIED')
  ),
  CONSTRAINT chk_donors_blood_group_value CHECK (
    (blood_group IS NULL AND blood_group_source = 'UNKNOWN')
    OR (blood_group IS NOT NULL AND blood_group_source IN ('SELF_REPORTED','VERIFIED'))
  ),
  CONSTRAINT chk_donors_status CHECK (
    donor_status IN ('POTENTIAL','ACTIVE','INACTIVE','DEFERRED','SUSPENDED')
  ),
  CONSTRAINT chk_donors_contact_method CHECK (
    preferred_contact_method IN ('EMAIL','SMS','PHONE','NONE')
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Consent is event/history based: withdrawal is recorded on the relevant grant.
-- A later consent creates a new row with its own policy version and timestamp.
CREATE TABLE donor_consents (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  donor_id BIGINT UNSIGNED NOT NULL,
  consent_type VARCHAR(50) NOT NULL,
  policy_version VARCHAR(40) NOT NULL,
  consented_at DATETIME(3) NOT NULL,
  withdrawn_at DATETIME(3) NULL,
  captured_by_user_id BIGINT UNSIGNED NULL,
  capture_method VARCHAR(20) NOT NULL DEFAULT 'PORTAL',
  evidence_reference VARCHAR(255) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_donor_consents_donor_type_time (donor_id, consent_type, consented_at),
  KEY ix_donor_consents_captured_by (captured_by_user_id),
  CONSTRAINT fk_donor_consents_donor FOREIGN KEY (donor_id)
    REFERENCES donors(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_donor_consents_captured_by FOREIGN KEY (captured_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_donor_consents_capture_method CHECK (
    capture_method IN ('PORTAL','STAFF','PAPER','API')
  ),
  CONSTRAINT chk_donor_consents_withdrawal CHECK (
    withdrawn_at IS NULL OR withdrawn_at >= consented_at
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Slots are created by authorized branch staff. Booking services lock the slot
-- row, count active appointments, and insert only while capacity remains.
CREATE TABLE donor_appointment_slots (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  starts_at DATETIME(3) NOT NULL,
  ends_at DATETIME(3) NOT NULL,
  capacity SMALLINT UNSIGNED NOT NULL,
  slot_status VARCHAR(20) NOT NULL DEFAULT 'OPEN',
  created_by_user_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_donor_appointment_slots_public_id (public_id),
  UNIQUE KEY uq_donor_appointment_slots_id_branch (id, branch_id),
  KEY ix_donor_appointment_slots_branch_start_status (branch_id, starts_at, slot_status),
  CONSTRAINT fk_donor_appointment_slots_branch FOREIGN KEY (branch_id)
    REFERENCES blood_bank_branches(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_donor_appointment_slots_created_by FOREIGN KEY (created_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_donor_appointment_slots_time CHECK (ends_at > starts_at),
  CONSTRAINT chk_donor_appointment_slots_capacity CHECK (capacity > 0),
  CONSTRAINT chk_donor_appointment_slots_status CHECK (slot_status IN ('OPEN','CLOSED','CANCELLED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE donor_appointments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  donor_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  slot_id BIGINT UNSIGNED NOT NULL,
  appointment_start_at DATETIME(3) NOT NULL,
  appointment_end_at DATETIME(3) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
  coordinator_user_id BIGINT UNSIGNED NULL,
  cancellation_reason VARCHAR(500) NULL,
  notes TEXT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_donor_appointments_public_id (public_id),
  UNIQUE KEY uq_donor_appointments_id_donor (id, donor_id),
  KEY ix_donor_appointments_branch_start_status (branch_id, appointment_start_at, status),
  KEY ix_donor_appointments_donor_start (donor_id, appointment_start_at),
  KEY ix_donor_appointments_slot_status (slot_id, status),
  KEY ix_donor_appointments_coordinator (coordinator_user_id, appointment_start_at),
  CONSTRAINT fk_donor_appointments_donor FOREIGN KEY (donor_id)
    REFERENCES donors(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_donor_appointments_branch FOREIGN KEY (branch_id)
    REFERENCES blood_bank_branches(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_donor_appointments_slot_branch FOREIGN KEY (slot_id, branch_id)
    REFERENCES donor_appointment_slots(id, branch_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_donor_appointments_coordinator FOREIGN KEY (coordinator_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_donor_appointments_time CHECK (appointment_end_at > appointment_start_at),
  CONSTRAINT chk_donor_appointments_status CHECK (
    status IN ('PENDING','CONFIRMED','CHECKED_IN','COMPLETED','CANCELLED','NO_SHOW','REJECTED')
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Assessment records are append-only in application workflows; reassessment
-- inserts a new row. Detailed clinical access is restricted by authorization.
CREATE TABLE donor_assessments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  donor_id BIGINT UNSIGNED NOT NULL,
  appointment_id BIGINT UNSIGNED NULL,
  assessed_by_user_id BIGINT UNSIGNED NOT NULL,
  assessment_at DATETIME(3) NOT NULL,
  outcome VARCHAR(24) NOT NULL,
  protocol_version VARCHAR(40) NOT NULL,
  reason_code VARCHAR(60) NULL,
  notes TEXT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_donor_assessments_donor_time (donor_id, assessment_at),
  KEY ix_donor_assessments_appointment (appointment_id),
  KEY ix_donor_assessments_assessed_by (assessed_by_user_id),
  CONSTRAINT fk_donor_assessments_donor FOREIGN KEY (donor_id)
    REFERENCES donors(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_donor_assessments_appointment_donor FOREIGN KEY (appointment_id, donor_id)
    REFERENCES donor_appointments(id, donor_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_donor_assessments_assessed_by FOREIGN KEY (assessed_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_donor_assessments_outcome CHECK (
    outcome IN ('ELIGIBLE','TEMPORARILY_DEFERRED','PERMANENTLY_DEFERRED','INCOMPLETE')
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO schema_migrations (version, description, checksum, execution_time_ms)
VALUES ('V003', 'Donors and appointments', NULL, 0);
