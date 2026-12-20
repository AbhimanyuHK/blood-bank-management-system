-- V007: Public and hospital blood requests, reviews and stock reservations
-- Requires V001-V006; MySQL 8.0.16+ with InnoDB.
-- Clinical prioritization, compatibility and allocation policies require domain-owner approval.
-- DDL may implicitly commit; back up first and use forward repairs if interrupted.
USE blood_bank;

CREATE TABLE blood_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  request_number VARCHAR(60) NOT NULL,
  request_channel VARCHAR(20) NOT NULL,
  requester_user_id BIGINT UNSIGNED NOT NULL,
  requesting_organization_id BIGINT UNSIGNED NULL,
  fulfilling_organization_id BIGINT UNSIGNED NULL,
  fulfilling_branch_id BIGINT UNSIGNED NULL,
  patient_reference VARCHAR(100) NULL,
  urgency VARCHAR(20) NOT NULL DEFAULT 'ROUTINE',
  clinical_context VARCHAR(500) NULL,
  requested_at DATETIME(3) NOT NULL,
  required_by DATETIME(3) NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'DRAFT',
  submitted_via VARCHAR(20) NOT NULL DEFAULT 'PORTAL',
  external_reference VARCHAR(120) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_blood_requests_public_id (public_id),
  UNIQUE KEY uq_blood_requests_number (request_number),
  UNIQUE KEY uq_blood_requests_id_requesting_org (id, requesting_organization_id),
  KEY ix_blood_requests_hospital_queue (requesting_organization_id, status, requested_at),
  KEY ix_blood_requests_blood_bank_queue (fulfilling_organization_id, fulfilling_branch_id, status),
  KEY ix_blood_requests_requester (requester_user_id, requested_at),
  CONSTRAINT fk_blood_requests_requester FOREIGN KEY (requester_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_blood_requests_requesting_org FOREIGN KEY (requesting_organization_id)
    REFERENCES hospitals(organization_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_blood_requests_fulfilling_org FOREIGN KEY (fulfilling_organization_id)
    REFERENCES blood_banks(organization_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_blood_requests_fulfilling_branch FOREIGN KEY (fulfilling_branch_id, fulfilling_organization_id)
    REFERENCES blood_bank_branches(id, organization_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_blood_requests_channel CHECK (request_channel IN ('PUBLIC','HOSPITAL')),
  CONSTRAINT chk_blood_requests_requesting_org CHECK (
    (request_channel = 'PUBLIC' AND requesting_organization_id IS NULL) OR
    (request_channel = 'HOSPITAL' AND requesting_organization_id IS NOT NULL)
  ),
  CONSTRAINT chk_blood_requests_urgency CHECK (urgency IN ('ROUTINE','URGENT','EMERGENCY')),
  CONSTRAINT chk_blood_requests_status CHECK (
    status IN ('DRAFT','SUBMITTED','UNDER_REVIEW','APPROVED','PARTIALLY_FULFILLED','FULFILLED','REJECTED','ON_HOLD','CANCEL_REQUESTED','CANCELLED','EXPIRED')
  ),
  CONSTRAINT chk_blood_requests_submitted_via CHECK (submitted_via IN ('PORTAL','API','STAFF')),
  CONSTRAINT chk_blood_requests_required_by CHECK (required_by IS NULL OR required_by >= requested_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE blood_request_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  blood_request_id BIGINT UNSIGNED NOT NULL,
  component_type_code VARCHAR(40) NOT NULL,
  blood_group VARCHAR(3) NULL,
  rh_type VARCHAR(10) NULL,
  requested_units INT UNSIGNED NOT NULL,
  fulfilled_units INT UNSIGNED NOT NULL DEFAULT 0,
  required_by DATETIME(3) NULL,
  special_requirements VARCHAR(500) NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_blood_request_items_public_id (public_id),
  UNIQUE KEY uq_blood_request_items_id_request (id, blood_request_id),
  KEY ix_blood_request_items_request_status (blood_request_id, status),
  CONSTRAINT fk_blood_request_items_request FOREIGN KEY (blood_request_id)
    REFERENCES blood_requests(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_blood_request_items_units CHECK (requested_units > 0 AND fulfilled_units <= requested_units),
  CONSTRAINT chk_blood_request_items_blood_group CHECK (blood_group IS NULL OR blood_group IN ('A+','A-','B+','B-','AB+','AB-','O+','O-')),
  CONSTRAINT chk_blood_request_items_status CHECK (status IN ('PENDING','APPROVED','PARTIALLY_FULFILLED','FULFILLED','REJECTED','CANCELLED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE request_status_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  blood_request_id BIGINT UNSIGNED NOT NULL,
  from_status VARCHAR(24) NULL,
  to_status VARCHAR(24) NOT NULL,
  changed_by_user_id BIGINT UNSIGNED NULL,
  reason VARCHAR(500) NULL,
  metadata JSON NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_request_status_history_request_time (blood_request_id, created_at),
  CONSTRAINT fk_request_status_history_request FOREIGN KEY (blood_request_id)
    REFERENCES blood_requests(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_request_status_history_actor FOREIGN KEY (changed_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE request_reviews (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  blood_request_id BIGINT UNSIGNED NOT NULL,
  review_type VARCHAR(40) NOT NULL,
  decision VARCHAR(24) NOT NULL,
  reviewed_by_user_id BIGINT UNSIGNED NOT NULL,
  reviewed_at DATETIME(3) NOT NULL,
  notes VARCHAR(1000) NULL,
  policy_version VARCHAR(40) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_request_reviews_request_time (blood_request_id, reviewed_at),
  KEY ix_request_reviews_reviewer (reviewed_by_user_id, reviewed_at),
  CONSTRAINT fk_request_reviews_request FOREIGN KEY (blood_request_id)
    REFERENCES blood_requests(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_request_reviews_reviewer FOREIGN KEY (reviewed_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_request_reviews_decision CHECK (decision IN ('APPROVE','REJECT','HOLD','REQUEST_INFORMATION'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Generated nullable key allows multiple historical reservations but at most one ACTIVE
-- reservation per component. The service must still lock request/item/component rows.
CREATE TABLE stock_reservations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  request_item_id BIGINT UNSIGNED NOT NULL,
  component_id BIGINT UNSIGNED NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  active_component_id BIGINT UNSIGNED GENERATED ALWAYS AS (
    CASE WHEN status = 'ACTIVE' THEN component_id ELSE NULL END
  ) STORED,
  reserved_at DATETIME(3) NOT NULL,
  expires_at DATETIME(3) NULL,
  released_at DATETIME(3) NULL,
  created_by_user_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_stock_reservations_public_id (public_id),
  UNIQUE KEY uq_stock_reservations_active_component (active_component_id),
  KEY ix_stock_reservations_request_status (request_item_id, status),
  KEY ix_stock_reservations_component_status (component_id, status),
  CONSTRAINT fk_stock_reservations_request_item FOREIGN KEY (request_item_id)
    REFERENCES blood_request_items(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_stock_reservations_component FOREIGN KEY (component_id)
    REFERENCES components(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_stock_reservations_creator FOREIGN KEY (created_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_stock_reservations_status CHECK (status IN ('ACTIVE','CONSUMED','RELEASED','EXPIRED')),
  CONSTRAINT chk_stock_reservations_expiry CHECK (expires_at IS NULL OR expires_at > reserved_at),
  CONSTRAINT chk_stock_reservations_release CHECK (
    (status IN ('RELEASED','EXPIRED') AND released_at IS NOT NULL) OR
    (status IN ('ACTIVE','CONSUMED') AND released_at IS NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO schema_migrations (version, description, checksum, execution_time_ms)
VALUES ('V007', 'Blood requests and stock reservations', NULL, 0);
