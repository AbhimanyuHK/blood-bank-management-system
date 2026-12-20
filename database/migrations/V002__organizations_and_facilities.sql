-- V002: Organization profiles and facilities
-- Requires V001 and MySQL 8.0.16+ (enforced CHECK constraints).
-- Apply once, after database/migrations/V001__identity_and_access.sql.
-- MySQL DDL may implicitly commit. Back up first; use forward repairs if interrupted.
USE blood_bank;

CREATE TABLE blood_banks (
  organization_id BIGINT UNSIGNED NOT NULL,
  license_number VARCHAR(100) NULL,
  license_valid_until DATE NULL,
  operational_contact_user_id BIGINT UNSIGNED NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (organization_id),
  UNIQUE KEY uq_blood_banks_license_number (license_number),
  KEY ix_blood_banks_operational_contact (operational_contact_user_id),
  CONSTRAINT fk_blood_banks_organization FOREIGN KEY (organization_id)
    REFERENCES organizations(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_blood_banks_operational_contact FOREIGN KEY (operational_contact_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE blood_bank_branches (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  organization_id BIGINT UNSIGNED NOT NULL,
  branch_code VARCHAR(40) NOT NULL,
  name VARCHAR(160) NOT NULL,
  address_line_1 VARCHAR(200) NULL,
  address_line_2 VARCHAR(200) NULL,
  city VARCHAR(100) NULL,
  state_or_region VARCHAR(100) NULL,
  postal_code VARCHAR(20) NULL,
  country_code CHAR(2) NULL,
  timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
  contact_email VARCHAR(254) NULL,
  contact_phone_e164 VARCHAR(20) NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'PENDING_APPROVAL',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_blood_bank_branches_public_id (public_id),
  UNIQUE KEY uq_blood_bank_branches_org_code (organization_id, branch_code),
  UNIQUE KEY uq_blood_bank_branches_id_org (id, organization_id),
  KEY ix_blood_bank_branches_org_status (organization_id, status),
  KEY ix_blood_bank_branches_city_status (city, status),
  CONSTRAINT fk_blood_bank_branches_blood_bank FOREIGN KEY (organization_id)
    REFERENCES blood_banks(organization_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_blood_bank_branches_status CHECK (status IN ('PENDING_APPROVAL','ACTIVE','SUSPENDED','CLOSED')),
  CONSTRAINT chk_blood_bank_branches_country CHECK (country_code IS NULL OR country_code REGEXP '^[A-Z]{2}$')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE hospitals (
  organization_id BIGINT UNSIGNED NOT NULL,
  facility_code VARCHAR(60) NULL,
  facility_type VARCHAR(40) NOT NULL DEFAULT 'GENERAL',
  license_number VARCHAR(100) NULL,
  license_valid_until DATE NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (organization_id),
  UNIQUE KEY uq_hospitals_facility_code (facility_code),
  UNIQUE KEY uq_hospitals_license_number (license_number),
  CONSTRAINT fk_hospitals_organization FOREIGN KEY (organization_id)
    REFERENCES organizations(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_hospitals_facility_type CHECK (facility_type IN ('GENERAL','MULTISPECIALTY','SPECIALTY','TEACHING','TRAUMA','OTHER'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE hospital_departments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  hospital_id BIGINT UNSIGNED NOT NULL,
  department_code VARCHAR(40) NOT NULL,
  name VARCHAR(120) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_hospital_departments_public_id (public_id),
  UNIQUE KEY uq_hospital_departments_hospital_code (hospital_id, department_code),
  KEY ix_hospital_departments_hospital_status (hospital_id, status),
  CONSTRAINT fk_hospital_departments_hospital FOREIGN KEY (hospital_id)
    REFERENCES hospitals(organization_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_hospital_departments_status CHECK (status IN ('ACTIVE','INACTIVE'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Branch scope is optional for organization-wide assignments. When supplied,
-- the composite FK guarantees that the branch belongs to the same organization.
ALTER TABLE user_role_assignments
  ADD COLUMN branch_id BIGINT UNSIGNED NULL AFTER organization_id,
  ADD KEY ix_user_role_assignments_branch_active (branch_id, revoked_at),
  ADD CONSTRAINT chk_user_role_assignments_branch_org
    CHECK (branch_id IS NULL OR organization_id IS NOT NULL),
  ADD CONSTRAINT fk_user_role_assignments_branch_org
    FOREIGN KEY (branch_id, organization_id)
    REFERENCES blood_bank_branches(id, organization_id)
    ON UPDATE RESTRICT ON DELETE RESTRICT;

-- Organization type/profile consistency and role-scope compatibility are
-- validated by the organization and authorization services. A plain FK cannot
-- enforce the discriminator value in organizations.organization_type.
INSERT INTO schema_migrations (version, description, checksum, execution_time_ms)
VALUES ('V002', 'Organization profiles and facilities', NULL, 0);
