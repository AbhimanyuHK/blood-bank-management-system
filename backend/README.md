# BloodLink API

Express 5 / JavaScript API using MySQL 8, mysql2, parameterized SQL, Zod, JWT access tokens, rotating HttpOnly refresh cookies and Jest/Supertest. No TypeScript or ORM is used.

## Run

From the repository root:

~~~powershell
Copy-Item .env.example .env
npm install
npm run db:migrate
npm run dev
~~~

API base URL: http://localhost:4000/api/v1.

## Implemented route groups

- /auth: registration (pending verification), login, refresh, logout and current identity.
- /organizations: organization onboarding/approval, branch lifecycle, memberships, role assignments and hospital departments.
- /donors: donor profile self-service and scoped donor lookup.
- /appointments: slot lookup/management, booking, coordination, assessment capture.
- /donations: collection records; collected units start in quarantine.
- /operations/requests: public/hospital request submit/list, branch assignment, review and queue.
- /operations/laboratory: sample registration, approved test-catalog lookup, result recording and independent review.
- /operations/components: component processing, component test/review and controlled release decisions.
- /operations/inventory: location management, stock listing and component movement.
- /operations/reservations: item-level clinical allocation approval by a separate authorized reviewer, followed by explicit reservation of a selected released component for an approved request item.
- /operations/issues: prepare, second-person authorize and record an issue.
- /operations/dispatches: dispatch creation/status and hospital-scoped delivery confirmation.
- /integrations/clients: hospital-scoped sandbox API client management, one-time secret display, rotation and revocation.
- /integrations/v1/blood-requests: ERP/HIS client-credential authentication, scoped hospital request submission with idempotency, and scoped hospital request listing.

The full OpenAPI contract is in backend/openapi.yaml.

## Organization context and authorization

Organization-scoped calls require a bearer token and X-Organization-Id. Branch-scoped calls also require X-Branch-Id. The API verifies active organization membership, active branch, role scope and explicit permission grants. Body-supplied organization IDs are not trusted.

The migration catalogue does not automatically grant roles permissions. For disposable local testing only, see database/seed/dev_role_permissions.sql and database/seed/development_bootstrap.sql. Never use those scripts in production.

## Transaction and clinical controls

- Request review decisions are recorded with status history.
- Reservation, issue, dispatch and inventory mutations use transaction boundaries and row locks.
- Component allocation is explicit; the system does not auto-compute compatibility.
- A reservation does not count as fulfilment; fulfilled units are counted at issue.
- Issue authorization requires a different user from the preparer.
- Laboratory result review requires a different user from the performer.
- Component release is blocked without active required tests, accepted independent component-test reviews under the selected protocol version, and a distinct authorized release actor.
- Donor blood group is copied to a component only when its source is VERIFIED; self-reported blood group is not propagated as verified.
- Tenant-scoped lab, inventory, request, issue and dispatch lookups validate the selected organization/branch.

## Tests

~~~powershell
npm test
npm run lint
npm run db:migrate
npm run test:mysql
~~~

The MySQL integration test is opt-in and checks the configured local database. The manual GitHub workflow additionally applies all migrations to a clean MySQL 8.4 service and runs the integration suite.

## External integrations and production prerequisites

API-client authentication, scoped request operations and secret rotation are implemented for sandbox ERP/HIS clients. Production secret-vault integration, webhook delivery workers, email/SMS delivery, document storage/scanning and notification providers still require implementation/configuration. Their schema tables are not evidence that those providers are connected.

Qualified blood-bank professionals must approve clinical catalogues, protocols, result interpretation and release policies. The API records those authorized decisions and does not invent them.
