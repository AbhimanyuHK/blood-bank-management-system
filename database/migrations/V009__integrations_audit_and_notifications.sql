-- V009: Integrations, documents, notifications, audit and transactional outbox
-- Requires V001-V008; MySQL 8.0.16+ with InnoDB.
-- Store file bytes in private object storage; never expose storage keys or secrets publicly.
-- Validate webhook destinations against SSRF, DNS rebinding and redirect risks.
-- DDL may implicitly commit; back up first and use forward repairs if interrupted.
USE blood_bank;

CREATE TABLE api_clients (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  organization_id BIGINT UNSIGNED NOT NULL,
  client_name VARCHAR(120) NOT NULL,
  client_id VARCHAR(100) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  environment VARCHAR(20) NOT NULL DEFAULT 'SANDBOX',
  created_by_user_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_api_clients_public_id (public_id),
  UNIQUE KEY uq_api_clients_client_id (client_id),
  KEY ix_api_clients_org_status (organization_id, status),
  CONSTRAINT fk_api_clients_organization FOREIGN KEY (organization_id)
    REFERENCES organizations(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_api_clients_creator FOREIGN KEY (created_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_api_clients_status CHECK (status IN ('PENDING','ACTIVE','SUSPENDED','REVOKED')),
  CONSTRAINT chk_api_clients_environment CHECK (environment IN ('SANDBOX','PRODUCTION'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE api_client_secrets (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  api_client_id BIGINT UNSIGNED NOT NULL,
  secret_hash VARCHAR(255) NOT NULL,
  label VARCHAR(80) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expires_at DATETIME(3) NULL,
  revoked_at DATETIME(3) NULL,
  PRIMARY KEY (id),
  KEY ix_api_client_secrets_client_active (api_client_id, revoked_at, expires_at),
  CONSTRAINT fk_api_client_secrets_client FOREIGN KEY (api_client_id)
    REFERENCES api_clients(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_api_client_secrets_expiry CHECK (expires_at IS NULL OR expires_at > created_at),
  CONSTRAINT chk_api_client_secrets_revoked CHECK (revoked_at IS NULL OR revoked_at >= created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE api_client_scopes (
  api_client_id BIGINT UNSIGNED NOT NULL,
  scope_code VARCHAR(100) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (api_client_id, scope_code),
  CONSTRAINT fk_api_client_scopes_client FOREIGN KEY (api_client_id)
    REFERENCES api_clients(id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE idempotency_records (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  api_client_id BIGINT UNSIGNED NOT NULL,
  idempotency_key VARCHAR(128) NOT NULL,
  request_hash CHAR(64) NOT NULL,
  response_status SMALLINT UNSIGNED NULL,
  response_body JSON NULL,
  resource_type VARCHAR(60) NULL,
  resource_public_id CHAR(36) NULL,
  expires_at DATETIME(3) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_idempotency_records_client_key (api_client_id, idempotency_key),
  KEY ix_idempotency_records_expiry (expires_at),
  CONSTRAINT fk_idempotency_records_client FOREIGN KEY (api_client_id)
    REFERENCES api_clients(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_idempotency_records_expiry CHECK (expires_at > created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE webhooks (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  organization_id BIGINT UNSIGNED NOT NULL,
  target_url VARCHAR(2048) NOT NULL,
  signing_secret_hash VARCHAR(255) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_webhooks_public_id (public_id),
  KEY ix_webhooks_org_status (organization_id, status),
  CONSTRAINT fk_webhooks_organization FOREIGN KEY (organization_id)
    REFERENCES organizations(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_webhooks_status CHECK (status IN ('PENDING','ACTIVE','SUSPENDED','REVOKED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE webhook_subscriptions (
  webhook_id BIGINT UNSIGNED NOT NULL,
  event_code VARCHAR(100) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (webhook_id, event_code),
  CONSTRAINT fk_webhook_subscriptions_webhook FOREIGN KEY (webhook_id)
    REFERENCES webhooks(id) ON UPDATE RESTRICT ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE webhook_deliveries (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  webhook_id BIGINT UNSIGNED NOT NULL,
  event_id CHAR(36) NOT NULL,
  payload JSON NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  attempt_count INT UNSIGNED NOT NULL DEFAULT 0,
  next_attempt_at DATETIME(3) NULL,
  last_http_status SMALLINT UNSIGNED NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  delivered_at DATETIME(3) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_webhook_deliveries_webhook_event (webhook_id, event_id),
  KEY ix_webhook_deliveries_retry (status, next_attempt_at),
  CONSTRAINT fk_webhook_deliveries_webhook FOREIGN KEY (webhook_id)
    REFERENCES webhooks(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_webhook_deliveries_status CHECK (status IN ('PENDING','IN_PROGRESS','DELIVERED','RETRY','FAILED','CANCELLED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE documents (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  organization_id BIGINT UNSIGNED NULL,
  uploaded_by_user_id BIGINT UNSIGNED NOT NULL,
  storage_key VARCHAR(500) NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  content_type VARCHAR(120) NOT NULL,
  file_size_bytes BIGINT UNSIGNED NOT NULL,
  checksum_sha256 CHAR(64) NOT NULL,
  classification VARCHAR(30) NOT NULL,
  malware_scan_status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_documents_public_id (public_id),
  UNIQUE KEY uq_documents_storage_key (storage_key),
  KEY ix_documents_org_classification (organization_id, classification, created_at),
  CONSTRAINT fk_documents_organization FOREIGN KEY (organization_id)
    REFERENCES organizations(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_documents_uploader FOREIGN KEY (uploaded_by_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_documents_size CHECK (file_size_bytes > 0),
  CONSTRAINT chk_documents_classification CHECK (classification IN ('PUBLIC','INTERNAL','CONFIDENTIAL','RESTRICTED')),
  CONSTRAINT chk_documents_scan_status CHECK (malware_scan_status IN ('PENDING','CLEAN','INFECTED','ERROR'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE delivery_confirmations
  ADD COLUMN evidence_document_id BIGINT UNSIGNED NULL AFTER notes,
  ADD KEY ix_delivery_confirmations_evidence (evidence_document_id),
  ADD CONSTRAINT fk_delivery_confirmations_document FOREIGN KEY (evidence_document_id)
    REFERENCES documents(id) ON UPDATE RESTRICT ON DELETE RESTRICT;

ALTER TABLE request_status_history
  ADD COLUMN changed_by_api_client_id BIGINT UNSIGNED NULL AFTER changed_by_user_id,
  ADD KEY ix_request_status_history_api_actor (changed_by_api_client_id),
  ADD CONSTRAINT fk_request_status_history_api_actor FOREIGN KEY (changed_by_api_client_id)
    REFERENCES api_clients(id) ON UPDATE RESTRICT ON DELETE RESTRICT;

CREATE TABLE notifications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  channel VARCHAR(20) NOT NULL,
  template_code VARCHAR(80) NOT NULL,
  subject VARCHAR(200) NULL,
  payload JSON NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  scheduled_at DATETIME(3) NULL,
  sent_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_notifications_public_id (public_id),
  KEY ix_notifications_user_created (user_id, created_at),
  KEY ix_notifications_status_schedule (status, scheduled_at),
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_notifications_channel CHECK (channel IN ('EMAIL','SMS','PUSH','IN_APP')),
  CONSTRAINT chk_notifications_status CHECK (status IN ('PENDING','SCHEDULED','SENT','FAILED','CANCELLED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE notification_deliveries (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  notification_id BIGINT UNSIGNED NOT NULL,
  provider_reference VARCHAR(160) NULL,
  attempt_number INT UNSIGNED NOT NULL,
  status VARCHAR(20) NOT NULL,
  error_code VARCHAR(80) NULL,
  attempted_at DATETIME(3) NOT NULL,
  next_attempt_at DATETIME(3) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_notification_deliveries_attempt (notification_id, attempt_number),
  KEY ix_notification_deliveries_retry (status, next_attempt_at),
  CONSTRAINT fk_notification_deliveries_notification FOREIGN KEY (notification_id)
    REFERENCES notifications(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_notification_deliveries_attempt CHECK (attempt_number > 0),
  CONSTRAINT chk_notification_deliveries_status CHECK (status IN ('SENT','FAILED','RETRY','BOUNCED','CANCELLED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE audit_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  actor_user_id BIGINT UNSIGNED NULL,
  actor_api_client_id BIGINT UNSIGNED NULL,
  organization_id BIGINT UNSIGNED NULL,
  action_code VARCHAR(100) NOT NULL,
  resource_type VARCHAR(80) NOT NULL,
  resource_public_id CHAR(36) NULL,
  result VARCHAR(20) NOT NULL,
  ip_address VARBINARY(16) NULL,
  correlation_id CHAR(36) NULL,
  metadata JSON NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_audit_logs_public_id (public_id),
  KEY ix_audit_logs_org_time (organization_id, created_at),
  KEY ix_audit_logs_resource (resource_type, resource_public_id),
  KEY ix_audit_logs_user_time (actor_user_id, created_at),
  KEY ix_audit_logs_api_time (actor_api_client_id, created_at),
  CONSTRAINT fk_audit_logs_user FOREIGN KEY (actor_user_id)
    REFERENCES users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_audit_logs_api_client FOREIGN KEY (actor_api_client_id)
    REFERENCES api_clients(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT fk_audit_logs_organization FOREIGN KEY (organization_id)
    REFERENCES organizations(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT chk_audit_logs_actor CHECK (
    (actor_user_id IS NOT NULL AND actor_api_client_id IS NULL) OR
    (actor_user_id IS NULL AND actor_api_client_id IS NOT NULL)
  ),
  CONSTRAINT chk_audit_logs_result CHECK (result IN ('SUCCESS','DENIED','ERROR'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE outbox_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  event_id CHAR(36) NOT NULL,
  aggregate_type VARCHAR(80) NOT NULL,
  aggregate_public_id CHAR(36) NOT NULL,
  event_type VARCHAR(100) NOT NULL,
  payload JSON NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  attempt_count INT UNSIGNED NOT NULL DEFAULT 0,
  available_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  processed_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_outbox_events_event_id (event_id),
  KEY ix_outbox_events_dispatch (status, available_at),
  KEY ix_outbox_events_aggregate (aggregate_type, aggregate_public_id, created_at),
  CONSTRAINT chk_outbox_events_status CHECK (status IN ('PENDING','PROCESSING','PROCESSED','RETRY','FAILED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO schema_migrations (version, description, checksum, execution_time_ms)
VALUES ('V009', 'Integrations, audit, documents and notifications', NULL, 0);
