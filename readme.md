# Blood Bank Management System

A centralized platform connecting blood donors, blood banks, hospitals, and hospital information systems.

## Technology Stack

- **Frontend:** Next.js with JavaScript
- **Backend:** Node.js and Express.js with JavaScript
- **Database:** MySQL 8.0.16+ using raw SQL scripts
- **Database driver:** mysql2
- **API:** REST with OpenAPI/Swagger
- **Authentication and authorization:** JWT, refresh-token rotation, and role-based access control

The project uses JavaScript only. SQL files are the source of truth for database schema changes; no ORM or Prisma is used.

## Run on Windows

### Prerequisites

Install the following:

- Node.js 22 or later
- npm (included with Node.js)
- MySQL Server 8.0.16 or later
- Git

Confirm Node.js and npm are available in PowerShell:

```powershell
node --version
npm --version
```

### 1. Clone the repository

```powershell
git clone https://github.com/AbhimanyuHK/blood-bank-management-system.git
cd blood-bank-management-system
```

### 2. Configure environment variables

Create your local environment file:

```powershell
Copy-Item .env.example .env
```

Open `.env` and configure your MySQL connection details. Set the database name to `blood_bank`.

- `DB_USER` and `DB_PASSWORD`: application/runtime database account.
- `DB_MIGRATION_USER` and `DB_MIGRATION_PASSWORD`: database account used to create the database and apply schema migrations.
- `DB_ALLOW_PUBLIC_KEY_RETRIEVAL`: set to `true` only when MySQL is running on the same Windows machine and `DB_HOST` is `localhost`, `127.0.0.1`, or `::1`. This is a local-development workaround for `sha256_password`; leave it `false` for remote databases and use verified TLS or a trusted server public key.

The migration account needs the required database and DDL permissions. If migration credentials are omitted, the runner falls back to `DB_USER` and `DB_PASSWORD`; use a suitably privileged account for initial setup. Never commit your real `.env` file or credentials.

### MySQL `sha256_password` authentication on local Windows

If a migration command reports that `sha256_password` needs the server RSA public key, and MySQL is installed on this same machine, set this in `.env`:

```dotenv
DB_HOST=localhost
DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true
```

Then retry the command. The runner rejects this setting for non-loopback hosts. For a remote MySQL server, do not enable public-key retrieval over an untrusted connection; configure verified TLS or provide the server's trusted RSA public key instead.

### 3. Install dependencies

```powershell
npm install
```

### 4. Review migration status

The status and dry-run commands are read-only. They expect the database and migration ledger to have already been created.

```powershell
npm run db:migrate:status
npm run db:migrate:dry-run
```

### 5. Create the database and apply migrations

Run:

```powershell
npm run db:migrate
```

The migration runner executes `database/00_create_database.sql` first, then applies pending SQL files from `database/migrations/` in version order.

### 6. Verify migration status

```powershell
npm run db:migrate:status
```

### Migration safety notes

- Run migrations against a development database first; do not run unverified migrations directly against production.
- Back up the database before applying schema changes.
- MySQL DDL statements may implicitly commit. If a migration fails, inspect the actual database state and repair it with a forward migration; do not assume the entire file was rolled back or blindly rerun it.
- Do not edit migration files that have already been applied. Add a new versioned migration for subsequent schema changes.
- The migration runner records SHA-256 checksums for successfully applied migrations and detects changes to recorded migration files.

## Repository Structure

```text
database/
  00_create_database.sql
  migrations/
  procedures/
  functions/
  triggers/
  views/
  seed/
document/
scripts/
  migrate.js
package.json
.env.example
readme.md
```

See the `document/` directory for the high-level design, low-level design, database ER diagram, role-permission matrix, and API specification.

## Current Application Surface

The repository includes a Next.js donor-facing portal for registration/sign-in, donor profile self-service, appointment slot lookup, booking and cancellation, plus the Express API and MySQL migration foundation. Organization onboarding, memberships, branch administration, donor assessment and quarantined collection are available through API endpoints. The database also contains schemas for laboratory, component processing, inventory, blood requests and distribution; those schemas do not imply that their operational API and portal workflows are complete.

## Backend Foundation

The initial JavaScript Express API is in `backend/`. It includes environment validation, a MySQL connection pool, health endpoints, account registration/login, JWT access tokens, rotating HttpOnly refresh cookies, authentication middleware, organization-scoped permission checks, rate limiting, structured errors, and Jest/Supertest tests.

Configure the backend variables in `.env`, especially a random `JWT_ACCESS_SECRET` of at least 32 characters and the exact frontend `CORS_ORIGINS` allow-list.

Run from PowerShell:

```powershell
npm install
npm test
npm run lint
npm run dev
```

The API defaults to `http://localhost:4000`. See [backend/README.md](./backend/README.md) and [backend/openapi.yaml](./backend/openapi.yaml) for the endpoint contract and security notes. Registration creates a `PENDING_VERIFICATION` account; activation/verification delivery is intentionally not bypassed by this foundation.


## Web portal

From a second PowerShell terminal:

```powershell
cd frontend
Copy-Item .env.example .env.local
npm install
npm run dev
```

Open http://localhost:3000. Run the Express API separately and allow the frontend origin in `CORS_ORIGINS`.

## Manual GitHub validation

The Product validation workflow is triggered only with `workflow_dispatch`. Pushes and pull requests do not start CI. Open GitHub Actions, select Product validation, and choose Run workflow to run backend tests/coverage, backend lint, frontend lint/build and repository policy checks.

## Product readiness boundary

Laboratory testing/review, component processing/release, stock management/reservation, hospital requests, issue/dispatch/delivery, API-client authentication and external integration delivery still need end-to-end API and portal implementation. Do not use the platform for clinical decisions or production blood distribution until qualified domain owners approve the protocols and the missing workflows are implemented and validated. User activation/verification delivery and role-to-permission grants also require explicit administrative and governance setup.


## Web portal

From a second PowerShell terminal:

    cd frontend
    Copy-Item .env.example .env.local
    npm install
    npm run dev

Open http://localhost:3000. Run the Express API separately and allow the frontend origin in `CORS_ORIGINS`.

## Manual GitHub validation

The Product validation workflow is triggered only with `workflow_dispatch`. Pushes and pull requests do not start CI. Open GitHub Actions, select Product validation, and choose Run workflow to run backend tests/coverage, backend lint, frontend lint/build and repository policy checks.

## Product readiness boundary

Laboratory testing/review, component processing/release, stock management/reservation, hospital requests, issue/dispatch/delivery, API-client authentication and external integration delivery still need end-to-end API and portal implementation. Do not use the platform for clinical decisions or production blood distribution until qualified domain owners approve the protocols and the missing workflows are implemented and validated. User activation/verification delivery and role-to-permission grants also require explicit administrative and governance setup.
