# Express backend foundation

This backend is JavaScript-only and uses Express 5, MySQL `mysql2`, parameterized SQL, and Jest/Supertest. SQL migrations remain the schema source of truth. No ORM is used.

## Included

- Express application, Helmet security headers, CORS allow-list, JSON size limit, request IDs and structured errors.
- Environment validation with Zod.
- MySQL connection pool and readiness probe.
- Registration (pending verification), login, JWT access tokens, HttpOnly refresh cookie, refresh-token rotation/reuse detection, logout and current-user endpoint.
- Password hashing with bcryptjs; refresh tokens are stored as SHA-256 hashes.
- Authentication middleware and organization-scoped permission middleware.
- Authentication and API rate limits.
- Jest unit and Supertest integration tests.
- Initial OpenAPI 3.1 contract for implemented endpoints.

## Environment

Copy `.env.example` to `.env`. Set a random `JWT_ACCESS_SECRET` of at least 32 characters. Configure `CORS_ORIGINS` as a comma-separated exact origin allow-list. The runtime DB account should have only the application permissions it needs; do not use the schema migration account.

## Run

From the repository root:

```powershell
npm install
npm test
npm run dev
```

The API listens on `http://localhost:4000` by default.

## Initial endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/health/live` | Process liveness |
| GET | `/health/ready` | MySQL readiness |
| POST | `/api/v1/auth/register` | Create a pending account |
| POST | `/api/v1/auth/login` | Login for an active account |
| POST | `/api/v1/auth/refresh` | Rotate refresh cookie |
| POST | `/api/v1/auth/logout` | Revoke refresh token |
| GET | `/api/v1/auth/me` | Read current authenticated identity |

Registration deliberately creates `PENDING_VERIFICATION` users. Login is denied until a separately approved verification/activation workflow changes the account to `ACTIVE`. Do not activate accounts automatically in production.

## Security and scope notes

- Access tokens are short-lived JWTs; refresh tokens are opaque, rotated, and stored as hashes.
- Refresh tokens are delivered only in an HttpOnly, SameSite=Strict cookie. Set HTTPS in production; cookies become Secure automatically under `NODE_ENV=production`.
- Refresh and logout requests enforce an allow-listed Origin in production. Add a CSRF strategy before expanding cookie-authenticated state-changing endpoints.
- RBAC middleware requires explicit role-permission grants. V001 intentionally seeds no grants; protected domain routes must remain denied until the approved matrix is seeded.
- Organization authorization uses `X-Organization-Id` as a public organization UUID and verifies active membership. Never trust organization IDs in request bodies.
- This is an application foundation, not a complete donor, clinical, inventory, issue or distribution workflow. Domain transitions need qualified approval and dedicated services/tests.
- The API does not yet implement a public account verification delivery mechanism, password reset, MFA, hospital client credentials, or full OpenAPI publication.
