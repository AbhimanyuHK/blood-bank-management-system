# Versioned schema migrations

Apply scripts in strict order to the `blood_bank` database. Run `database/00_create_database.sql` first, then V001 through V025 in numeric order. Each migration inserts its version into `schema_migrations` only after its DDL/DML statements complete.

## Migration inventory

| Version | File | Scope |
|---|---|---|
| V001 | `V001__identity_and_access.sql` | Users, credentials, roles, permissions, organizations and memberships |
| V002 | `V002__organizations_and_facilities.sql` | Blood banks, branches, hospitals, departments and branch-scoped roles |
| V003 | `V003__donors_and_appointments.sql` | Donors, consent, appointment slots, appointments and assessments |
| V004 | `V004__donations_and_collection.sql` | Donation events and quarantined collected units |
| V005 | `V005__laboratory_and_components.sql` | Lab samples/catalog/runs, components, test results and release decisions |
| V006 | `V006__inventory_and_reservations.sql` | Inventory locations, component location, movements, adjustments and transfers |
| V007 | `V007__blood_requests.sql` | Public/hospital requests, request items, reviews, status history and stock reservations |
| V008 | `V008__issue_and_distribution.sql` | Blood issues, issue lines, dispatches and delivery confirmations |
| V009 | `V009__integrations_audit_and_notifications.sql` | API clients, idempotency, webhooks, documents, notifications, audit and outbox |
| V010 | `V010__core_business_permissions.sql` | Organization and hospital permission catalogue (no role grants) |
| V011 | `V011__unique_active_role_assignments.sql` | Unique active role assignments by organization/branch scope |
| V012 | `V012__lab_result_review.sql` | Independent reviewer identity, timestamp and decision fields for laboratory results |
| V013 | `V013__operational_public_ids.sql` | Public UUIDs for inventory locations, lab test runs and component test results |
| V014 | `V014__request_item_clinical_review.sql` | Item-level clinical allocation review records required before reservation |
| V015 | `V015__clinical_allocation_permission.sql` | Dedicated clinical allocation permission, separate from operational request review |
| V016 | `V016__organization_testing_super_users.sql` | Blood-bank-only and hospital-only testing super-user roles and permission grants |
| V017 | `V017__governed_laboratory_catalogue.sql` | Organization-scoped catalogue drafts, independent approval, simulated/real separation and audit trail |
| V018 | `V018__laboratory_reviewer_role_audit.sql` | Persist reviewer role and audit independent laboratory review |
| V019 | `V019__medical_officer_laboratory_review_queue.sql` | Scoped Medical Officer laboratory review access |
| V020 | `V020__super_user_test_mode_catalogue_approval.sql` | Demo Super User catalogue approval mode |
| V021 | `V021__demo_super_user_audit_modes.sql` | Explicit demo audit modes for single-login workflows |
| V022 | `V022__mark_historical_super_user_approvals_demo_only.sql` | Mark historical Super User approvals as demo-only |
| V023 | `V023__demo_component_blood_group_entry.sql` | Audited non-clinical component blood-group entry |
| V024 | `V024__issue_preparation_and_demo_authorization.sql` | Separate issue preparation from authorization; support explicit demo authorization |
| V025 | `V025__dispatch_preparation_audit.sql` | Separate dispatch preparation from physical dispatch hand-off |

All V001-V025 migration files are present. V012 adds persisted independent review metadata; V013 adds public UUIDs to operational tables; V014 adds item-level clinical allocation review traceability; V015 adds a dedicated clinical allocation permission; V016 adds organization-scoped testing super-user roles without granting platform access. V017 adds organization-scoped laboratory catalogue governance; existing active catalogue rows are returned to draft because their legacy records lack approval provenance. V018 records the role of each laboratory result reviewer and explicitly grants the Blood Bank Super User independent result-review permission. V019 grants Medical Officers access to the scoped laboratory review queue without granting sample registration or test-entry permission. The V006 filename retains the original planned name; stock reservations are created in V007 because they depend on request items created there.

## Run migrations with Node.js

The repository includes a JavaScript runner at `scripts/migrate.js`. It reads the existing SQL files; the SQL remains the source of truth.

### One-time setup (Windows PowerShell)

```powershell
Copy-Item .env.example .env
# Edit .env and set DB_HOST, DB_PORT, DB_NAME, DB_MIGRATION_USER and DB_MIGRATION_PASSWORD
npm install
```

Use a dedicated migration account with permission to create the `blood_bank` database, create/alter tables, indexes and constraints, and read/update `schema_migrations`. The runner uses `DB_MIGRATION_USER` / `DB_MIGRATION_PASSWORD`; if omitted, it falls back to `DB_USER` / `DB_PASSWORD`. Do not use a limited runtime account for schema deployment.

### Commands

```powershell
# Show which migrations are pending or applied
npm run db:migrate:status

# Preview pending files without executing their SQL
npm run db:migrate:dry-run

# Create the database if needed and apply pending SQL migrations in order
npm run db:migrate
```

The status and dry-run commands are read-only and expect the database and migration ledger to exist already. The normal migration command runs the bootstrap SQL automatically before applying migrations. The runner calculates a SHA-256 checksum for each SQL file and stores it after successful execution. Already-applied migrations with matching checksums are skipped. If an older/manual run left a ledger row with a NULL checksum, the runner warns and skips it because it cannot prove which file contents were applied.

The runner intentionally stops at the first error. Because MySQL DDL can implicitly commit, inspect the database and ledger before attempting any repair or rerun. Do not edit a migration that has been applied; create a new forward migration instead.

## Apply and verify

1. Back up the database.
2. Confirm the target schema is `blood_bank` and MySQL is 8.0.16 or newer.
3. Apply the bootstrap, then each migration once, in ascending order.
4. Stop on the first error. Do not blindly rerun a partially executed DDL migration.
5. Inspect actual tables and constraints, repair forward with a reviewed script, then record the migration only after verification.

Check recorded versions:

```sql
USE blood_bank;
SELECT version, description, success, installed_at
FROM schema_migrations
ORDER BY version;
```

Check created tables:

```sql
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'blood_bank'
  AND table_type = 'BASE TABLE'
ORDER BY table_name;
```

## Important operating notes

- These scripts have been committed to the repository; they have **not** been executed or integration-tested against your MySQL instance. Apply them in a development database first.
- MySQL DDL may implicitly commit. A failed migration may leave some tables or indexes created even when its ledger row is absent. Inspect before forward repair; do not assume rollback will undo DDL.
- Migration checksums are currently NULL placeholders in the ledger inserts. Before adopting automated migration execution, calculate and persist SHA-256 checksums in a reviewed migration runner.
- Do not edit a migration after it has been applied to a shared environment. Add a new forward migration.
- V001 intentionally does not grant permissions through `role_permissions`. Populate role grants only after the role/permission matrix receives explicit approval. For disposable local development only, optional bootstrap and sample grant scripts are under `database/seed/`; they bypass production verification and must never be run against production.
- Organization type/profile consistency, role compatibility, membership scope and branch authorization require service-layer checks in addition to foreign keys.
- Clinical eligibility, test catalogues, test interpretation, compatibility, release, storage, transport, issue and recall policies require qualified blood-bank and regulatory approval.
- A component starts in `QUARANTINED`; collection or test entry does not make it available. Only an authorized release workflow under an approved protocol may release stock.
- Inventory reservation must lock and re-check the request item and component in a MySQL transaction. The unique active-component key is a final concurrency guard, not a replacement for service validation.
- Cross-organization transfers remain disabled until governance, licensing, custody and receiving controls are approved.
- Keep personal and clinical data minimized, tenant-scoped and access-restricted. Store document bytes in private object storage, not a public web directory.
