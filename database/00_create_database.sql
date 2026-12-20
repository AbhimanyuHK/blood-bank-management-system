-- Blood Bank Management System
-- Database bootstrap for MySQL 8.0+
-- Database identifier uses an underscore: blood_bank (not blood-bank).
-- Run this script using a database deployment account with CREATE DATABASE privilege.

CREATE DATABASE IF NOT EXISTS `blood_bank`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

-- Select the application database for subsequent migration scripts.
USE `blood_bank`;

-- Migration ledger. A migration is recorded only after its SQL completes.
-- MySQL DDL may implicitly commit; failed partial DDL requires forward repair.
CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(20) NOT NULL,
  description VARCHAR(200) NOT NULL,
  checksum CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
  installed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  execution_time_ms BIGINT UNSIGNED NOT NULL DEFAULT 0,
  success BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Application tables are created by versioned migrations.
-- Do not add application tables manually outside the migration history.
