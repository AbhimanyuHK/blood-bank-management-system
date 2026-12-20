# Blood Bank Management API

JavaScript-only Express 5 backend using MySQL 8, `mysql2`, parameterized raw SQL, Zod validation, JWT access tokens, rotating HttpOnly refresh tokens, and Jest/Supertest. SQL migrations remain the source of truth. No TypeScript, Prisma, or ORM is used.

## Implemented capabilities

- Environment validation, MySQL pool, health/readiness endpoints, structured errors, request IDs, Helmet, CORS allow-list and rate limits.
- User registration (pending verification), login, access tokens, refresh-token rotation/reuse detection, logout and current-user endpoint.
- Organization onboarding for blood banks and hospitals. Organization/profile/member/initial admin-role creation is transactional; new organizations start in `PENDING_APPROVAL`.
- Blood bank branch creation and listing, with branch-aware permission checks.
- Organization membership invitations and lifecycle management (`INVITED`, `ACTIVE`, `SUSPENDED`, `ENDED`).
- Organization-scoped role assignment to active members, with optional blood bank branch scope.
- Hospital department creation and listing.
- Donor self-service profile creation, retrieval and restricted updates. Self-service cannot change donor eligibility/status or blood-group verification.
- Scoped donor lookup for authorized operational roles.
- OpenAPI 3.1 contract at `backend/openapi.yaml`.

## Database

Database: `blood_bank`.

Apply the migrations from the repository root:

```powershell
Copy-Item .env.example .env
npm install
npm run db:migrate:dry-run
npm run db:migrate
npm run db:migrate:status
```

The current schema requires MySQL 8.0.16+ and InnoDB. Use a dedicated migration account for migrations and a least-privilege application account at runtime. MySQL DDL can implicitly commit; back up before applying migrations and use forward repairs if a DDL migration is interrupted.

V010 adds the organization/hospital permission catalogue. V011 enforces uniqueness for active role assignments at each organization/branch scope. V010 intentionally does not grant permissions to roles. The role-permission matrix is still a proposed governance baseline; do not enable operational permissions until organization owners and clinical/privacy governance approve the matrix. The platform bootstrap account and initial role grants must be provisioned through a controlled administrative process.

## Run the API

```powershell
npm run dev
```

Default local URL: `http://localhost:4000`.

## Tests

```powershell
npm test
npm run lint
```

Optional live MySQL schema integration check (uses the credentials in `.env`):

```powershell
npm run test:mysql
```

The MySQL integration suite is intentionally opt-in. It performs read-only checks against the configured database and does not create or modify application records.

## API routes

| Method | Path | Purpose |
|---|---|---|
| GET | `/health/live` | Process liveness |
| GET | `/health/ready` | MySQL readiness |
| POST | `/api/v1/auth/register` | Create a pending account |
| POST | `/api/v1/auth/login` | Login an active account |
| POST | `/api/v1/auth/refresh` | Rotate refresh cookie |
| POST | `/api/v1/auth/logout` | Revoke refresh token |
| GET | `/api/v1/auth/me` | Current authenticated identity |
| POST | `/api/v1/organizations` | Create blood bank or hospital (platform permission) |
| GET/PATCH | `/api/v1/organizations/:publicId` | Read/update organization |
| PATCH | `/api/v1/organizations/:publicId/status` | Platform approval/suspension/closure |
| GET/POST | `/api/v1/organizations/:publicId/branches` | List/create blood bank branches |
| PATCH | `/api/v1/organizations/:publicId/branches/:branchPublicId/status` | Activate/suspend/close a branch |
| GET/POST | `/api/v1/organizations/:publicId/memberships` | List members / invite a user |
| PATCH | `/api/v1/organizations/:publicId/memberships/:membershipId` | Change membership status |
| POST | `/api/v1/organizations/:publicId/role-assignments` | Assign a role to an active member |
| GET | `/api/v1/organizations/roles` | List active role definitions |
| GET/POST | `/api/v1/organizations/:publicId/departments` | List/create hospital departments |
| POST/GET/PATCH | `/api/v1/donors/me` | Create/read/update own donor profile |
| GET | `/api/v1/donors/:publicId` | Scoped donor lookup |

## Organization and branch context

All organization-scoped requests require a bearer access token and `X-Organization-Id` containing the organization public UUID. For branch-scoped role assignments, also send `X-Branch-Id`. The organization header must exactly match the organization UUID in the resource path. The backend verifies active membership, explicit permission grants, role scope and branch scope; body-supplied organization IDs are never trusted.

## Security and domain boundaries

- Registration creates `PENDING_VERIFICATION` accounts. Login requires `ACTIVE`; the account activation/verification delivery workflow is not implemented.
- New organizations and blood bank branches start in `PENDING_APPROVAL`. This API does not silently activate regulated organizations.
- Public donor endpoints operate only on the authenticated user's own profile. A self-reported blood group is not a verified laboratory result and donor status remains `POTENTIAL`.
- Role definitions and permission codes are seeded, but role-to-permission grants are deliberately absent until the matrix is approved. Deny-by-default authorization is expected.
- Branch assignments cannot be used as organization-wide access. A branch-scoped role must supply the matching `X-Branch-Id`; branch listings are filtered to that branch. Organization membership, role assignment, organization profile and hospital department administration require organization-wide assignments.
- Suspending/ending a membership revokes that member's active organization role assignments. Suspending/closing an organization or branch revokes the corresponding scoped role assignments; reactivation does not silently restore privileges.
- Clinical donor eligibility, collection, testing, component release, compatibility, stock reservation, issue, dispatch and delivery transitions are not implemented by these CRUD endpoints. They require separate qualified clinical/operational governance and transactional workflows.
- Password reset, MFA, API-client authentication, full CSRF protection for future cookie-authenticated state-changing routes, and production notification delivery remain future work.


## Donor appointment and collection workflows

- Donors can view available future slots, book their own appointments, list appointments and cancel future pending/confirmed bookings.
- Blood-bank staff with explicit appointment permissions can create slots, list branch appointments and perform state-checked transitions.
- Slot capacity and donor overlap checks run within MySQL transactions with row locks.
- Authorized assessors can append an assessment to a checked-in appointment with a protocol version. The API records an assessor-supplied outcome; it does not calculate clinical eligibility.
- Collection requires a checked-in appointment and the latest assessment for that appointment to be ELIGIBLE. Donation, unit creation and appointment completion are transactional. Every newly collected unit starts in QUARANTINED state; laboratory testing and authorized release are separate workflows.
