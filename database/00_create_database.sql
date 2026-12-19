-- Blood Bank Management System
-- Database bootstrap for MySQL 8.0+
-- Database identifier uses an underscore: blood_bank (not blood-bank).
-- Run this script using a database deployment account with CREATE DATABASE privilege.

CREATE DATABASE IF NOT EXISTS `blood_bank`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

-- Select the application database for subsequent migration scripts.
USE `blood_bank`;

-- Application tables are created by versioned migrations.
-- Do not add application tables manually outside the migration history.
