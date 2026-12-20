-- V006: Inventory locations, movements, adjustments and transfers
-- Requires V001-V005; MySQL 8.0.16+ with InnoDB.
-- Cross-organization transfers remain disabled until governance and custody rules are approved.
-- DDL may implicitly commit; back up first and use forward repairs if interrupted.
USE blood_bank;

CREATE TABLE inventory_locations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  organization_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  location_code VARCHAR(40) NOT NULL,
  name VARCHAR(120) NOT NULL,
  location_type VARCHAR(30) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_inventory_locations_branch_code (branch_id, location_code),
  UNIQUE KEY uq_inventory_locations_id_org_branch (id, organization_id, branch_id),
  CONSTRAINT fk_inventory_locations_branch_org FOREIGN KEY (branch_id, organization_id)
    REFERENCES blood_bank_branches(id, organization_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_inventory_locations_type CHECK (location_type IN ('STORAGE','QUARANTINE','PROCESSING','DISPATCH','OTHER')),
  CONSTRAINT chk_inventory_locations_status CHECK (status IN ('ACTIVE','INACTIVE','RESTRICTED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE components
  ADD COLUMN storage_location_id BIGINT UNSIGNED NULL AFTER status,
  ADD KEY ix_components_storage_location (storage_location_id),
  ADD CONSTRAINT fk_components_storage_location FOREIGN KEY (storage_location_id)
    REFERENCES inventory_locations(id) ON UPDATE RESTRICT ON DELETE RESTRICT;

CREATE TABLE inventory_movements (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  component_id BIGINT UNSIGNED NOT NULL,
  organization_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  from_location_id BIGINT UNSIGNED NULL,
  to_location_id BIGINT UNSIGNED NULL,
  movement_type VARCHAR(30) NOT NULL,
  reference_type VARCHAR(40) NULL,
  reference_id BIGINT UNSIGNED NULL,
  performed_by_user_id BIGINT UNSIGNED NOT NULL,
  occurred_at DATETIME(3) NOT NULL,
  reason VARCHAR(500) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_inventory_movements_public_id (public_id),
  KEY ix_inventory_movements_component_time (component_id, occurred_at),
  KEY ix_inventory_movements_org_branch_time (organization_id, branch_id, occurred_at),
  CONSTRAINT fk_inventory_movements_component_scope FOREIGN KEY (component_id, organization_id, branch_id)
    REFERENCES components(id, organization_id, branch_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_inventory_movements_from_location FOREIGN KEY (from_location_id, organization_id, branch_id)
    REFERENCES inventory_locations(id, organization_id, branch_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_inventory_movements_to_location FOREIGN KEY (to_location_id, organization_id, branch_id)
    REFERENCES inventory_locations(id, organization_id, branch_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_inventory_movements_actor FOREIGN KEY (performed_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_inventory_movements_type CHECK (movement_type IN ('RECEIPT','PUT_AWAY','MOVE','RESERVATION','RELEASE','ISSUE','ADJUSTMENT','TRANSFER_OUT','TRANSFER_IN','DISCARD','RECALL')),
  CONSTRAINT chk_inventory_movements_location CHECK (from_location_id IS NOT NULL OR to_location_id IS NOT NULL),
  CONSTRAINT chk_inventory_movements_different_locations CHECK (from_location_id IS NULL OR to_location_id IS NULL OR from_location_id <> to_location_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE inventory_adjustments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  organization_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  component_id BIGINT UNSIGNED NOT NULL,
  adjustment_type VARCHAR(30) NOT NULL,
  reason_code VARCHAR(50) NOT NULL,
  reason TEXT NOT NULL,
  requested_by_user_id BIGINT UNSIGNED NOT NULL,
  approved_by_user_id BIGINT UNSIGNED NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  approved_at DATETIME(3) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_inventory_adjustments_public_id (public_id),
  KEY ix_inventory_adjustments_branch_status (organization_id, branch_id, status, created_at),
  CONSTRAINT fk_inventory_adjustments_component_scope FOREIGN KEY (component_id, organization_id, branch_id)
    REFERENCES components(id, organization_id, branch_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_inventory_adjustments_actor FOREIGN KEY (requested_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_inventory_adjustments_approver FOREIGN KEY (approved_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_inventory_adjustments_type CHECK (adjustment_type IN ('STATUS','LOCATION','QUANTITY_CORRECTION','WRITE_OFF')),
  CONSTRAINT chk_inventory_adjustments_status CHECK (status IN ('PENDING','APPROVED','REJECTED','APPLIED','CANCELLED')),
  CONSTRAINT chk_inventory_adjustments_approval CHECK (
    (approved_by_user_id IS NULL AND approved_at IS NULL) OR
    (approved_by_user_id IS NOT NULL AND approved_at IS NOT NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE inventory_transfers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  from_organization_id BIGINT UNSIGNED NOT NULL,
  from_branch_id BIGINT UNSIGNED NOT NULL,
  to_organization_id BIGINT UNSIGNED NOT NULL,
  to_branch_id BIGINT UNSIGNED NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'DRAFT',
  requested_by_user_id BIGINT UNSIGNED NOT NULL,
  approved_by_user_id BIGINT UNSIGNED NULL,
  dispatched_at DATETIME(3) NULL,
  received_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_inventory_transfers_public_id (public_id),
  KEY ix_inventory_transfers_from_status (from_organization_id, from_branch_id, status),
  KEY ix_inventory_transfers_to_status (to_organization_id, to_branch_id, status),
  CONSTRAINT fk_inventory_transfers_from_branch FOREIGN KEY (from_branch_id, from_organization_id)
    REFERENCES blood_bank_branches(id, organization_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_inventory_transfers_to_branch FOREIGN KEY (to_branch_id, to_organization_id)
    REFERENCES blood_bank_branches(id, organization_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_inventory_transfers_requester FOREIGN KEY (requested_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_inventory_transfers_approver FOREIGN KEY (approved_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_inventory_transfers_status CHECK (status IN ('DRAFT','PENDING_APPROVAL','APPROVED','DISPATCHED','RECEIVED','REJECTED','CANCELLED')),
  CONSTRAINT chk_inventory_transfers_different_branch CHECK (from_branch_id <> to_branch_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE inventory_transfer_lines (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  transfer_id BIGINT UNSIGNED NOT NULL,
  component_id BIGINT UNSIGNED NOT NULL,
  line_status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
  received_condition VARCHAR(40) NULL,
  received_by_user_id BIGINT UNSIGNED NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_inventory_transfer_lines_transfer_component (transfer_id, component_id),
  KEY ix_inventory_transfer_lines_component (component_id, line_status),
  CONSTRAINT fk_inventory_transfer_lines_transfer FOREIGN KEY (transfer_id)
    REFERENCES inventory_transfers(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_inventory_transfer_lines_component FOREIGN KEY (component_id)
    REFERENCES components(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_inventory_transfer_lines_receiver FOREIGN KEY (received_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_inventory_transfer_lines_status CHECK (line_status IN ('PENDING','DISPATCHED','RECEIVED','REJECTED','CANCELLED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO schema_migrations (version, description, checksum, execution_time_ms)
VALUES ('V006', 'Inventory locations and movements', NULL, 0);
