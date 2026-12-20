# Deployment and Operations

## Components

- Web: Next.js application in `frontend/`.
- API: Express application in `backend/`.
- Database: MySQL 8.0.16+ with InnoDB.
- SQL migration runner: `scripts/migrate.js`.

Deploy the web and API as separate services. Keep the API and database on private networking; expose only the web application and API ingress. Use HTTPS at ingress and configure the exact frontend origin in `CORS_ORIGINS`.

## Required configuration

API environment: `NODE_ENV`, `PORT`, `DB_HOST`, `DB_PORT`, `DB_NAME=blood_bank`, `DB_USER`, `DB_PASSWORD`, `DB_MIGRATION_USER`, `DB_MIGRATION_PASSWORD`, `JWT_ACCESS_SECRET`, `CORS_ORIGINS`, and `TRUST_PROXY` only behind a trusted reverse proxy.

Web environment: `NEXT_PUBLIC_API_BASE_URL`.

Never commit production secrets. Do not use local public-key retrieval for remote MySQL. Configure verified TLS and certificate validation for database connections.

## Database release

1. Take and verify a restorable database backup.
2. Review pending migration SQL and its impact.
3. Apply migrations using the dedicated migration identity.
4. Verify `schema_migrations` and application readiness.
5. Deploy API and web artifacts.
6. Run smoke tests against a non-production environment before promotion.

MySQL DDL may implicitly commit. Failed migrations require inspection and forward repair; do not assume DDL rollback.

## Operational prerequisites not supplied by this repository

Configure email/SMS delivery, secure file storage and malware scanning, API client credentials, observability/alerting, secret rotation, backup retention and restore drills, incident response, privacy retention/deletion controls, and qualified clinical protocol governance. Existing schema objects do not mean external providers or operating procedures are integrated.

## Clinical safety

The software must not invent eligibility, test interpretation, component compatibility, release or transfusion rules. Collected units remain quarantined until a qualified, approved laboratory and release process is implemented. A green software build is not evidence of clinical readiness.


## Manual CI validation

GitHub Actions is configured with workflow_dispatch only. Pushes and pull requests do not trigger validation. Run Product validation manually from the repository Actions tab. The workflow applies migrations to a disposable MySQL 8.4 service, runs database-backed tests, backend tests/lint, frontend lint/build and JavaScript/no-ORM policy checks.

## Local development bootstrap

Use database/seed/development_bootstrap.sql only on a disposable local database after registering the intended administrator. Use database/seed/development_activate_user.sql for additional test users and database/seed/dev_role_permissions.sql for the optional sample role grants. These scripts bypass production identity verification and governance and must never be run against production.
