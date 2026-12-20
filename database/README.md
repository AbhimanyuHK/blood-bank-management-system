# Database scripts

This project uses raw MySQL SQL scripts as the only database schema and migration mechanism. Do not add an ORM or ORM-specific schema files.

## Setup order

1. Run `00_create_database.sql` to create the `blood_bank` database.
2. Apply numbered scripts in `migrations/` in ascending version order. The bootstrap creates `schema_migrations`; each migration records itself only after its statements complete.
3. Load approved reference data from `seed/` where required.
4. Deploy reviewed database objects from `procedures/`, `functions/`, `triggers/`, and `views/` in the order documented by each release.

## Conventions

- MySQL 8.0+ and InnoDB; `utf8mb4` character set.
- Use versioned names such as `V001__identity_and_access.sql`.
- Never edit an applied migration; add a new forward migration.
- Use the `schema_migrations` table created by the bootstrap to record successful versions, descriptions, optional SHA-256 checksums, and execution duration. The checksum may be populated by a future migration runner.
- Review DDL for implicit commits; do not assume DDL can be rolled back transactionally.
- Use explicit transaction handling for DML workflows that reserve, move, issue, or release inventory.
- Use `DECLARE EXIT HANDLER FOR SQLEXCEPTION` in stored-program scripts when a multi-statement transactional DML operation needs rollback and rethrow behavior. Do not wrap non-transactional DDL in a misleading rollback promise.
- Keep production data, credentials, and real donor/patient information out of seed scripts.

`V001__identity_and_access.sql` is the first implemented domain migration. It creates the identity, organization, membership, role, and permission tables and seeds role/permission catalogues. Review and execute it only after the bootstrap.
