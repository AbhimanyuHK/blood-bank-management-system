-- V008: Blood issue, dispatch and delivery confirmation
-- Requires V001-V007; MySQL 8.0.16+ with InnoDB.
-- Authorization, compatibility and clinical issue checks must be enforced in services.
-- DDL may implicitly commit; back up first and use forward repairs if interrupted.
USE blood_bank;

ALTER TABLE stock_reservations
  ADD UNIQUE KEY uq_stock_reservations_id_component (id, component_id);

CREATE TABLE blood_issues (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  issue_number VARCHAR(60) NOT NULL,
  blood_request_id BIGINT UNSIGNED NOT NULL,
  organization_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'PREPARED',
  authorized_by_user_id BIGINT UNSIGNED NOT NULL,
  authorized_at DATETIME(3) NOT NULL,
  issued_by_user_id BIGINT UNSIGNED NULL,
  issued_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_blood_issues_public_id (public_id),
  UNIQUE KEY uq_blood_issues_number (issue_number),
  UNIQUE KEY uq_blood_issues_id_request (id, blood_request_id),
  KEY ix_blood_issues_request_time (blood_request_id, created_at),
  KEY ix_blood_issues_branch_status (organization_id, branch_id, status),
  CONSTRAINT fk_blood_issues_request FOREIGN KEY (blood_request_id)
    REFERENCES blood_requests(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_blood_issues_branch_org FOREIGN KEY (branch_id, organization_id)
    REFERENCES blood_bank_branches(id, organization_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_blood_issues_authorizer FOREIGN KEY (authorized_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_blood_issues_issuer FOREIGN KEY (issued_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_blood_issues_status CHECK (status IN ('PREPARED','AUTHORIZED','ISSUED','CANCELLED','VOIDED')),
  CONSTRAINT chk_blood_issues_issued CHECK (
    (issued_by_user_id IS NULL AND issued_at IS NULL) OR
    (issued_by_user_id IS NOT NULL AND issued_at IS NOT NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE issue_lines (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  blood_issue_id BIGINT UNSIGNED NOT NULL,
  blood_request_id BIGINT UNSIGNED NOT NULL,
  request_item_id BIGINT UNSIGNED NOT NULL,
  component_id BIGINT UNSIGNED NOT NULL,
  reservation_id BIGINT UNSIGNED NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'ALLOCATED',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_issue_lines_component (component_id),
  KEY ix_issue_lines_issue (blood_issue_id),
  KEY ix_issue_lines_request_item (request_item_id),
  CONSTRAINT fk_issue_lines_issue_request FOREIGN KEY (blood_issue_id, blood_request_id)
    REFERENCES blood_issues(id, blood_request_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_issue_lines_request_item FOREIGN KEY (request_item_id, blood_request_id)
    REFERENCES blood_request_items(id, blood_request_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_issue_lines_component FOREIGN KEY (component_id)
    REFERENCES components(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_issue_lines_reservation_component FOREIGN KEY (reservation_id, component_id)
    REFERENCES stock_reservations(id, component_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_issue_lines_status CHECK (status IN ('ALLOCATED','ISSUED','CANCELLED','RETURNED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE dispatches (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  blood_issue_id BIGINT UNSIGNED NOT NULL,
  dispatch_number VARCHAR(60) NOT NULL,
  carrier_reference VARCHAR(120) NULL,
  dispatched_at DATETIME(3) NULL,
  dispatched_by_user_id BIGINT UNSIGNED NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'PREPARED',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_dispatches_public_id (public_id),
  UNIQUE KEY uq_dispatches_number (dispatch_number),
  KEY ix_dispatches_issue (blood_issue_id),
  KEY ix_dispatches_status_time (status, dispatched_at),
  CONSTRAINT fk_dispatches_issue FOREIGN KEY (blood_issue_id)
    REFERENCES blood_issues(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_dispatches_dispatcher FOREIGN KEY (dispatched_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_dispatches_status CHECK (status IN ('PREPARED','DISPATCHED','IN_TRANSIT','DELIVERED','CANCELLED','RETURNED')),
  CONSTRAINT chk_dispatches_dispatched CHECK (
    (status IN ('PREPARED','CANCELLED') AND dispatched_at IS NULL) OR
    (status IN ('DISPATCHED','IN_TRANSIT','DELIVERED','RETURNED') AND dispatched_at IS NOT NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE delivery_confirmations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  dispatch_id BIGINT UNSIGNED NOT NULL,
  received_by_name VARCHAR(160) NOT NULL,
  received_by_user_id BIGINT UNSIGNED NULL,
  received_at DATETIME(3) NOT NULL,
  condition_code VARCHAR(40) NOT NULL,
  notes VARCHAR(1000) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_delivery_confirmations_dispatch (dispatch_id),
  CONSTRAINT fk_delivery_confirmations_dispatch FOREIGN KEY (dispatch_id)
    REFERENCES dispatches(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_delivery_confirmations_receiver FOREIGN KEY (received_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO schema_migrations (version, description, checksum, execution_time_ms)
VALUES ('V008', 'Issue and distribution', NULL, 0);
