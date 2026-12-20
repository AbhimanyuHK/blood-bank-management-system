-- V001: Identity and access foundation
-- Requires MySQL 8.0.16+ (enforced CHECK constraints) and InnoDB.
-- Apply after database/00_create_database.sql.
-- DDL can implicitly commit in MySQL. Back up first and use forward repairs if needed.
USE blood_bank;

CREATE TABLE users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  email VARCHAR(254) NULL,
  phone_e164 VARCHAR(20) NULL,
  full_name VARCHAR(160) NOT NULL,
  account_status VARCHAR(24) NOT NULL DEFAULT 'PENDING_VERIFICATION',
  email_verified_at DATETIME(3) NULL,
  phone_verified_at DATETIME(3) NULL,
  last_login_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_public_id (public_id),
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_phone_e164 (phone_e164),
  KEY ix_users_account_status_created (account_status, created_at),
  CONSTRAINT chk_users_login_identifier CHECK (email IS NOT NULL OR phone_e164 IS NOT NULL),
  CONSTRAINT chk_users_account_status CHECK (account_status IN ('PENDING_VERIFICATION','ACTIVE','SUSPENDED','CLOSED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE user_credentials (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  credential_type VARCHAR(30) NOT NULL,
  credential_hash VARCHAR(255) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  revoked_at DATETIME(3) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_credentials_user_type (user_id, credential_type),
  KEY ix_user_credentials_user_revoked (user_id, revoked_at),
  CONSTRAINT fk_user_credentials_user FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_user_credentials_type CHECK (credential_type IN ('PASSWORD','OIDC','SAML','OTHER'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE refresh_tokens (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  token_family_id CHAR(36) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  revoked_at DATETIME(3) NULL,
  replaced_by_token_id BIGINT UNSIGNED NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  user_agent_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_refresh_tokens_hash (token_hash),
  KEY ix_refresh_tokens_user_expiry (user_id, expires_at),
  KEY ix_refresh_tokens_family (token_family_id),
  CONSTRAINT fk_refresh_tokens_user FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_refresh_tokens_replaced_by FOREIGN KEY (replaced_by_token_id) REFERENCES refresh_tokens(id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE roles (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code VARCHAR(60) NOT NULL,
  name VARCHAR(100) NOT NULL,
  scope_type VARCHAR(20) NOT NULL,
  description VARCHAR(500) NULL,
  is_system BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_roles_code (code),
  KEY ix_roles_scope_active (scope_type, is_active),
  CONSTRAINT chk_roles_scope_type CHECK (scope_type IN ('PLATFORM','ORGANIZATION'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE permissions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code VARCHAR(100) NOT NULL,
  module VARCHAR(50) NOT NULL,
  description VARCHAR(500) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_permissions_code (code),
  KEY ix_permissions_module (module)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE role_permissions (
  role_id BIGINT UNSIGNED NOT NULL,
  permission_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (role_id, permission_id),
  KEY ix_role_permissions_permission (permission_id),
  CONSTRAINT fk_role_permissions_role FOREIGN KEY (role_id) REFERENCES roles(id) ON UPDATE RESTRICT ON DELETE CASCADE,
  CONSTRAINT fk_role_permissions_permission FOREIGN KEY (permission_id) REFERENCES permissions(id) ON UPDATE RESTRICT ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE organizations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  organization_type VARCHAR(20) NOT NULL,
  legal_name VARCHAR(200) NOT NULL,
  display_name VARCHAR(160) NOT NULL,
  registration_number VARCHAR(100) NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'PENDING_APPROVAL',
  email VARCHAR(254) NULL,
  phone_e164 VARCHAR(20) NULL,
  address_line_1 VARCHAR(200) NULL,
  address_line_2 VARCHAR(200) NULL,
  city VARCHAR(100) NULL,
  state_or_region VARCHAR(100) NULL,
  postal_code VARCHAR(20) NULL,
  country_code CHAR(2) NULL,
  timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_organizations_public_id (public_id),
  UNIQUE KEY uq_organizations_type_registration (organization_type, registration_number),
  KEY ix_organizations_type_status (organization_type, status),
  CONSTRAINT chk_organizations_type CHECK (organization_type IN ('BLOOD_BANK','HOSPITAL')),
  CONSTRAINT chk_organizations_status CHECK (status IN ('PENDING_APPROVAL','ACTIVE','SUSPENDED','CLOSED')),
  CONSTRAINT chk_organizations_country_code CHECK (country_code IS NULL OR country_code REGEXP '^[A-Z]{2}$')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE organization_memberships (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  organization_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  membership_status VARCHAR(20) NOT NULL DEFAULT 'INVITED',
  joined_at DATETIME(3) NULL,
  ended_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  active_user_id BIGINT UNSIGNED GENERATED ALWAYS AS (
    CASE WHEN membership_status = 'ACTIVE' THEN user_id ELSE NULL END
  ) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uq_org_memberships_active_user (organization_id, active_user_id),
  KEY ix_org_memberships_user_status (user_id, membership_status),
  KEY ix_org_memberships_org_status (organization_id, membership_status),
  CONSTRAINT fk_org_memberships_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_org_memberships_user FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_org_memberships_status CHECK (membership_status IN ('INVITED','ACTIVE','SUSPENDED','ENDED')),
  CONSTRAINT chk_org_memberships_dates CHECK (
    (membership_status = 'ACTIVE' AND joined_at IS NOT NULL AND ended_at IS NULL)
    OR membership_status <> 'ACTIVE'
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE user_role_assignments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  role_id BIGINT UNSIGNED NOT NULL,
  organization_id BIGINT UNSIGNED NULL,
  assigned_by_user_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  revoked_at DATETIME(3) NULL,
  PRIMARY KEY (id),
  KEY ix_user_role_assignments_user_active (user_id, revoked_at),
  KEY ix_user_role_assignments_org_active (organization_id, revoked_at),
  KEY ix_user_role_assignments_role_active (role_id, revoked_at),
  CONSTRAINT fk_user_role_assignments_user FOREIGN KEY (user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_user_role_assignments_role FOREIGN KEY (role_id) REFERENCES roles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_user_role_assignments_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_user_role_assignments_assigned_by FOREIGN KEY (assigned_by_user_id) REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Built-in role catalogue. PUBLIC_USER is intentionally not a role:
-- public users have ownership-scoped capabilities and no administrative role.
INSERT INTO roles (code, name, scope_type, description) VALUES
('PLATFORM_SUPER_ADMIN', 'Platform Super Admin', 'PLATFORM', 'Platform configuration and organization onboarding. No automatic clinical authority.'),
('BLOOD_BANK_ADMIN', 'Blood Bank Admin', 'ORGANIZATION', 'Administration of a blood bank organization.'),
('BLOOD_BANK_STAFF', 'Blood Bank Staff', 'ORGANIZATION', 'Operational tasks explicitly assigned within a blood bank.'),
('DONOR_COORDINATOR', 'Donor Coordinator', 'ORGANIZATION', 'Donor coordination and appointment management.'),
('MEDICAL_OFFICER', 'Medical Officer', 'ORGANIZATION', 'Clinical assessment and approved clinical decisions.'),
('LAB_TECHNICIAN', 'Laboratory Technician', 'ORGANIZATION', 'Authorized laboratory workflow and result entry.'),
('INVENTORY_MANAGER', 'Inventory Manager', 'ORGANIZATION', 'Inventory locations, reservations, movements and adjustments.'),
('DISPATCH_STAFF', 'Dispatch Staff', 'ORGANIZATION', 'Dispatch preparation and handover.'),
('COMPLIANCE_AUDITOR', 'Compliance Auditor', 'ORGANIZATION', 'Read-only compliance and audit review.'),
('HOSPITAL_ADMIN', 'Hospital Admin', 'ORGANIZATION', 'Administration of a hospital organization.'),
('HOSPITAL_COORDINATOR', 'Hospital Coordinator', 'ORGANIZATION', 'Hospital request coordination.'),
('DOCTOR', 'Doctor', 'ORGANIZATION', 'Clinical request information within approved hospital scope.'),
('HOSPITAL_STAFF', 'Hospital Staff', 'ORGANIZATION', 'Hospital request tracking and permitted operational tasks.'),
('HOSPITAL_INVENTORY_STAFF', 'Hospital Inventory Staff', 'ORGANIZATION', 'Hospital-side receipt and inventory tasks.');

-- Permission catalogue mirrors the proposed ROLE_PERMISSION_MATRIX.md.
-- Role-to-permission grants are deliberately not seeded until governance signs off.
INSERT INTO permissions (code, module, description) VALUES
('platform.organizations.manage','platform','Create, suspend and configure organizations'),
('platform.configuration.manage','platform','Manage platform configuration'),
('organization.profile.manage','organization','Update own organization profile'),
('organization.members.manage','organization','Manage own organization memberships'),
('organization.roles.assign','organization','Assign approved roles within own organization'),
('branch.manage','organization','Manage own blood bank branches'),
('donor.profile.create_own','donor','Create own donor profile'),
('donor.profile.read_own','donor','Read own donor profile'),
('donor.profile.update_own','donor','Update permitted own fields'),
('donor.profile.read_scoped','donor','Read donor data for an authorized operational purpose'),
('donor.consent.manage_own','donor','Record or withdraw own consent'),
('donor.appointment.create_own','appointment','Book own appointment'),
('donor.appointment.read_own','appointment','Read own appointments'),
('donor.appointment.manage_scoped','appointment','Coordinate appointments in assigned scope'),
('donor.assessment.record','donor','Record donor assessment'),
('donor.assessment.approve','donor','Approve assessment where policy requires'),
('donation.collection.record','donation','Record blood collection'),
('laboratory.sample.manage','laboratory','Manage sample workflow'),
('laboratory.result.record','laboratory','Record permitted test results'),
('laboratory.result.review','laboratory','Review or amend results through a controlled workflow'),
('component.process','component','Record component processing'),
('component.release.authorize','component','Authorize component release'),
('component.quarantine','component','Quarantine a component'),
('component.recall','component','Initiate or authorize a recall'),
('inventory.read_scoped','inventory','Read scoped inventory'),
('inventory.location.manage','inventory','Manage inventory locations'),
('inventory.reserve','inventory','Reserve eligible components'),
('inventory.adjust.request','inventory','Request inventory adjustment'),
('inventory.adjust.approve','inventory','Approve inventory adjustment'),
('inventory.transfer.request','inventory','Request stock transfer'),
('inventory.transfer.approve','inventory','Approve stock transfer'),
('inventory.transfer.receive','inventory','Confirm transfer receipt'),
('request.public.submit_own','request','Submit own public request'),
('request.public.read_own','request','Track own public request'),
('request.hospital.submit','request','Submit request for own hospital'),
('request.hospital.read_scoped','request','Read own hospital requests'),
('request.review','request','Review requests assigned to a blood bank'),
('request.approve','request','Approve a request under policy'),
('request.reject','request','Reject a request with a reason'),
('issue.prepare','distribution','Prepare an issue'),
('issue.authorize','distribution','Authorize an issue under policy'),
('issue.record','distribution','Record component issue'),
('dispatch.create','distribution','Create a dispatch'),
('dispatch.record','distribution','Record dispatch handover'),
('delivery.confirm','distribution','Confirm receipt in an authorized role'),
('integration.client.manage','integration','Manage own organization API clients'),
('integration.secret.rotate','integration','Rotate or revoke API credentials'),
('audit.read_scoped','audit','Read audit events in assigned scope'),
('report.read_scoped','reporting','Read approved scoped reports');

-- Record this migration only after all statements above complete successfully.
INSERT INTO schema_migrations (version, description, checksum, execution_time_ms)
VALUES ('V001', 'Identity and access foundation', NULL, 0);
