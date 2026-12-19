# Database scripts

This project uses raw MySQL SQL scripts as the only database schema and migration mechanism. Do not add an ORM or ORM-specific schema files.

## Setup order

1. Run `00_create_database.sql` to create the `blood_bank` database.
2. Apply numbered scripts in `migrations/` in ascending version order.
3. Load approved reference data from `seed/` where required.
4. Deploy reviewed database objects from `procedures/`, `functions/`, `triggers/`, and `views/` in the order documented by each release.

## Conventions

- MySQL 8.0+ and InnoDB; `utf8mb4` character set.
- Use versioned names such as `V001__identity_and_access.sql`.
- Never edit an applied migration; add a new forward migration.
- Maintain a `schema_migrations` table to record successful versions and checksums.
- Review DDL for implicit commits; do not assume DDL can be rolled back transactionally.
- Use explicit transaction handling for DML workflows that reserve, move, issue, or release inventory.
- Use `DECLARE EXIT HANDLER FOR SQLEXCEPTION` in stored-program scripts when a multi-statement transactional DML operation needs rollback and rethrow behavior. Do not wrap non-transactional DDL in a misleading rollback promise.
- Keep production data, credentials, and real donor/patient information out of seed scripts.

The only current SQL file is `00_create_database.sql`. Domain migrations will be added in dependency order after schema review.
