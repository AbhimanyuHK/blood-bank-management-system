# Blood Bank Management System

BloodLink is a multi-organization platform for public donors, blood banks and hospitals. It is built as a JavaScript modular monolith with a Next.js web portal, Express REST API and MySQL relational database.

## Technology and project rules

- Node.js 22+, Express 5 and JavaScript for the API.
- Next.js 15 / React 19 and JavaScript for the web application.
- MySQL 8.0.16+ with InnoDB and parameterized SQL through mysql2.
- SQL migration files are the schema source of truth.
- Zod request validation, JWT access tokens and rotating HttpOnly refresh cookies.
- Jest and Supertest for tests; ESLint for linting.
- **JavaScript only. No TypeScript, Prisma or other ORM.**

## Run on Windows

### Prerequisites

Install Node.js 22+, npm, Git and MySQL Server 8.0.16+.

~~~powershell
git clone https://github.com/AbhimanyuHK/blood-bank-management-system.git
cd blood-bank-management-system
Copy-Item .env.example .env
~~~

Edit .env and set DB_HOST, DB_PORT, DB_NAME=blood_bank, DB_USER, DB_PASSWORD, DB_MIGRATION_USER, DB_MIGRATION_PASSWORD, JWT_ACCESS_SECRET (random, 32+ characters) and CORS_ORIGINS=http://localhost:3000.

Install and apply SQL migrations:

~~~powershell
npm install
npm run db:migrate:status
npm run db:migrate:dry-run
npm run db:migrate
npm run db:migrate:status
~~~

Back up first. MySQL DDL may implicitly commit; inspect the actual schema and repair forward if a migration stops partway through. Never edit a migration already applied to a shared database.

Start the API:

~~~powershell
npm run dev
~~~

The API listens at http://localhost:4000; liveness and readiness are /health/live and /health/ready.

Open a second PowerShell terminal for the web application:

~~~powershell
cd frontend
Copy-Item .env.example .env.local
npm install
npm run dev
~~~

Open http://localhost:3000. The frontend uses NEXT_PUBLIC_API_BASE_URL to reach the API. The root .env must allow the frontend origin in CORS_ORIGINS. Donor services are available at /donor, public requests at /requests, hospital operations at /hospital, blood-bank operations at /operations and platform administration at /platform. The root dashboard also shows the workspaces allowed by the signed-in account.

## Application surfaces

### Public and donor portal
- Account registration and sign-in.
- Donor profile self-service; blood-group self-report is not treated as verified.
- Human-readable active blood-bank/branch discovery, appointment slot discovery, booking, history and cancellation.
- Public blood request submission and request tracking.

### Hospital request and ERP/HIS surface
- Hospital-scoped request submission/listing and hospital-scoped delivery confirmation.
- Organization-scoped sandbox API client creation, listing, secret rotation and revocation.
- ERP/HIS client authentication using client ID and secret headers, explicit scopes and Idempotency-Key-protected hospital request submission.
- The hospital request form selects the user's authorized hospital by display name and offers active blood-bank branches by organization and branch name; internal identifiers are handled by the application.

### Blood-bank operations
- Organization/branch administration, memberships and role assignment APIs.
- Donor appointment coordination, protocol-versioned assessment capture and collection into quarantine.
- Laboratory sample registration, test-run capture and independent review.
- Component processing into quarantine, component test capture/review and controlled release decision recording.
- Inventory locations, component movement, request review, qualified item-level clinical allocation review, component reservation, issue preparation/dual authorization/issue, dispatch and delivery confirmation.
- Operations workspace at /operations provides an authenticated branch-scoped interface to these workflows.

The web portal now includes distinct donor, public recipient, hospital, blood-bank operations and platform organization-directory workspaces. See [document/ROLE_BASED_UI_AND_RELEASE_PLAN.md](document/ROLE_BASED_UI_AND_RELEASE_PLAN.md) for the UI boundaries and production integration gates. Some advanced organization/member administration and external-provider workflows remain permission- and provider-dependent.

## Demo users and sample data (development/test only)

The repository includes 15 ready-to-use demo accounts covering platform administration, blood-bank operations, hospital roles, donors and public requesters. The idempotent seed also creates a demo blood bank, branch, hospital, Emergency Department, scoped memberships/roles, a potential donor and 21 future appointment slots (three daily slots for seven days) at the demo branch. Slots are synthetic scheduling fixtures, not evidence of a real-world service schedule.

1. Ensure the root `.env` points to your local `blood_bank` database and has the migration credentials configured.
2. Enable the demo seed explicitly in the root `.env`:

~~~env
APP_ENV=development
DB_SEED_DEMO_DATA=true
~~~

3. Apply migrations and seed the demo data:

~~~powershell
npm run db:migrate
~~~

The migration command applies pending schema migrations first, then runs the demo seed. If migrations are already up to date, the enabled seed still runs.

To re-apply the demo seed independently after migrations:

~~~powershell
npm run db:seed:demo
~~~

Both commands are idempotent for the demo fixtures. The seed runner refuses production mode and requires `APP_ENV=development` or `APP_ENV=test`, plus `DB_SEED_DEMO_DATA=true`. Set `DB_SEED_DEMO_DATA=false` to disable automatic seeding. Do not enable this on production or shared databases.

**Default password for all demo accounts:** `BloodBankDemo!2026`. You can override it with `DEMO_TEST_PASSWORD` in the local environment. Password hashes are generated using bcrypt; the plaintext password is not stored in SQL. Demo user credentials are reset to the configured demo password whenever the seed is run.

| Role | Demo username |
|---|---|
| Platform administrator | `platform.admin@bloodbank.test` |
| Blood bank administrator | `bb.admin@bloodbank.test` |
| Blood bank staff | `bb.staff@bloodbank.test` |
| Donor coordinator | `donor.coordinator@bloodbank.test` |
| Medical officer | `medical.officer@bloodbank.test` |
| Laboratory technician | `lab.tech@bloodbank.test` |
| Inventory manager | `inventory.manager@bloodbank.test` |
| Dispatch staff | `dispatch.staff@bloodbank.test` |
| Compliance auditor | `compliance@bloodbank.test` |
| Hospital administrator | `hospital.admin@bloodbank.test` |
| Hospital coordinator | `hospital.coordinator@bloodbank.test` |
| Doctor | `doctor@bloodbank.test` |
| Hospital staff | `hospital.staff@bloodbank.test` |
| Public donor | `donor.one@bloodbank.test` |
| Public requester | `requester@bloodbank.test` |

The seed creates future appointment-slot fixtures only; it does not create booked appointments. It intentionally does not fabricate clinical assessments, completed donations, laboratory results, released inventory, patient records or dispatches. Those records must be created through authorized application workflows and approved clinical policies. Full details: [database/seed/README.md](database/seed/README.md).

## Development test bootstrap (never production)

Registration creates a pending account. To test protected workflows in a disposable local database:

1. Register your intended development administrator in the portal.
2. Edit database/seed/development_bootstrap.sql and replace the email placeholder.
3. Execute that script against the local development database only. It activates the account and assigns the platform-super-admin role.
4. Execute database/seed/dev_role_permissions.sql to install the sample development role grants.
5. Sign in again and create/approve organizations and branches using the API.
6. Register additional test users and activate them with database/seed/development_activate_user.sql (edit its email first); it does not grant platform administration. Add memberships and assign operational roles using the organization APIs.

These scripts bypass production verification and governance. Never run them against production or shared environments. See database/seed/README.md.

Laboratory test catalogue entries are not pre-seeded with clinical rules. Configure only locally approved test codes and protocol versions using database/seed/lab_test_catalog_template.sql; a qualified laboratory owner must approve and activate them.

## Validation

Run locally from the repository root:

~~~powershell
npm test
npm run lint
~~~

For a configured MySQL database:

~~~powershell
npm run db:migrate
npm run test:mysql
~~~

For the web portal, from frontend/:

~~~powershell
npm run lint
npm run build
~~~

## Manual GitHub Actions

The Product validation workflow is manual-only (workflow_dispatch). Pushes and pull requests do not trigger it.

To run it, open GitHub → Actions → Product validation → Run workflow. It validates:
- Backend Jest tests and lint.
- All SQL migrations against a clean ephemeral MySQL 8.4 service, followed by database-backed integration tests.
- Frontend lint and production build.
- JavaScript-only / no-ORM repository policy.

A green CI run validates software behavior and schema migration on the ephemeral test database. It does not certify clinical protocols, production security governance, external delivery providers or regulatory compliance.

## Important safety and production prerequisites

The application records authorized human decisions. It does not calculate donor eligibility, interpret laboratory values, determine blood-component compatibility, prioritize transfusion, or prescribe release/transfusion rules. A matching component code or blood-group field is a data check, **not** a clinical compatibility decision.

Collected units and processed components remain quarantined until the required approved test catalogue, independent result reviews and a separate authorized release decision are recorded. Qualified blood-bank professionals must configure and approve all clinical protocols, test codes and release policies.

Before production use, configure and verify:
- Email/SMS account activation and notification providers.
- Production role grants and platform bootstrap under approved governance.
- Verified TLS, secret manager, MFA/password recovery and session/CSRF policy review.
- Private file storage, malware scanning and document retention.
- ERP/HIS API client authentication, webhook delivery and idempotency policy.
- Monitoring, alerting, audit review, backups, restore drills and incident response.
- Privacy, consent, retention and applicable regulatory/legal review.

API client credential management and inbound ERP/HIS request endpoints are implemented. Webhook delivery workers, outbound notification providers, private document storage/scanning, audit-event population, outbox processing and production secret-vault integration still require implementation/configuration.

## Repository layout

~~~text
backend/       Express API, domain services and Jest/Supertest tests
frontend/      Next.js donor, request and operations workspaces
database/      Bootstrap SQL, versioned migrations and development seed templates
document/      Architecture, ERD, permissions, API and deployment documents
scripts/       MySQL migration runner and integration check
.github/       Manual-only Product validation workflow
~~~

See document/IMPLEMENTATION_STATUS.md for the implemented scope and remaining production integration prerequisites.
