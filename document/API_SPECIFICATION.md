# Blood Bank Management System — API Specification

Related: [HLD](./HIGH_LEVEL_DESIGN.md) · [LLD](./LOW_LEVEL_DESIGN.md)

| Attribute | Value |
|---|---|
| Version | 1.0 proposal |
| Base path | /api/v1 |
| Protocol | HTTPS + JSON REST |
| Backend | Node.js + Express.js |
| Contract | OpenAPI 3.x |
| Integrations | Organization-scoped hospital ERP/HIS clients |

## 1. Scope

This document defines API conventions, security expectations, resource endpoints, representative payloads, errors, idempotency, and webhook behavior. It is a proposed contract. Clinical fields, required documentation, allocation rules, and workflow transitions require approval by blood-bank and hospital domain owners.

Next.js portals and external hospital systems consume the same versioned Express API. Public, blood bank, and hospital operations are separated by authorization and scope, not by trusting caller-supplied organization IDs.

## 2. General conventions

- HTTPS only; JSON request and response bodies.
- Public UUIDs in resource URLs; never expose internal database IDs.
- ISO 8601 timestamps with timezone offsets; persist UTC.
- Pagination initially uses page and pageSize with a server-enforced maximum.
- Filter and sort fields are allow-listed.
- Include a request/correlation ID in every response.
- Never return passwords, token hashes, secrets, or unnecessary clinical data.
- Require Idempotency-Key on retryable create/command operations.
- Clients cannot set server-controlled status fields directly.
- Breaking API changes require a new major version path.

## 3. Authentication and authorization

### 3.1 Human users

Use short-lived access tokens and securely rotated refresh tokens. Prefer secure, HttpOnly, SameSite cookies for browser sessions where appropriate, with CSRF protection for cookie-authenticated state changes.

Minimal JWT claims:
- sub: user public ID
- sid: session identifier
- iss, aud, iat, exp
- Optional active organization context, which must still be validated against current membership and roles

Do not rely on long-lived role claims. Verify active membership and permissions or use a short-lived cache with a revocation strategy.

### 3.2 Hospital ERP/HIS clients

Use OAuth 2.0 client credentials or an approved equivalent. Each client belongs to one hospital organization and receives explicit scopes.

Example scopes:
- requests:create
- requests:read
- requests:cancel
- availability:read
- webhooks:manage

Store only secret hashes or managed secret references. Show credentials once, support rotation/revocation, rate-limit by client, and audit client identity. Availability is informational and does not reserve or guarantee stock.

## 4. Response envelopes

Success:
~~~json
{
  "data": {},
  "meta": { "requestId": "correlation-uuid" }
}
~~~

Paginated:
~~~json
{
  "data": [],
  "meta": { "page": 1, "pageSize": 25, "total": 0, "requestId": "correlation-uuid" }
}
~~~

Error:
~~~json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request is invalid.",
    "details": [],
    "requestId": "correlation-uuid"
  }
}
~~~

Do not expose stack traces, SQL messages, secrets, or sensitive patient/donor values in errors.

## 5. HTTP status codes

| HTTP | Code examples | Meaning |
|---:|---|---|
| 400 | MALFORMED_JSON, INVALID_PARAMETER | Malformed request or parameter |
| 401 | UNAUTHENTICATED, TOKEN_EXPIRED | Missing or invalid authentication |
| 403 | PERMISSION_DENIED, ORGANIZATION_SCOPE_DENIED | Authenticated principal lacks authority |
| 404 | RESOURCE_NOT_FOUND | Missing or inaccessible resource |
| 409 | STATE_CONFLICT, IDEMPOTENCY_CONFLICT, RESOURCE_ALREADY_RESERVED | Current-state conflict |
| 422 | VALIDATION_ERROR, BUSINESS_RULE_VIOLATION | Request violates business rules |
| 429 | RATE_LIMITED | Rate limit exceeded |
| 500 | INTERNAL_ERROR | Unexpected server error |
| 503 | SERVICE_UNAVAILABLE | Temporary unavailability |

Use Retry-After for applicable 429/503 responses. Avoid revealing whether another tenant's resource exists.

## 6. Endpoint catalogue

All paths are relative to /api/v1. User = authenticated human; BB = authorized blood bank user in the resource's organization/branch; Hospital = authorized user in the requesting hospital; Client = hospital API client with required scope.

### 6.1 Authentication and account

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | /auth/register | Public | Register account |
| POST | /auth/login | Public | Authenticate |
| POST | /auth/refresh | Refresh session | Rotate credentials |
| POST | /auth/logout | User | Revoke session |
| GET | /me | User | Current account and permitted context |
| PATCH | /me | User | Update allowed account fields |

### 6.2 Donor and appointment

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | /donors | User | Create own donor profile |
| GET | /donors/me | User | Read own profile |
| PATCH | /donors/me | User | Update allowed own fields |
| POST | /donors/me/consents | User | Record consent |
| DELETE | /donors/me/consents/:consentId | User | Withdraw consent where permitted |
| GET | /blood-banks | Public | Search public directory |
| GET | /blood-banks/:id/branches | Public | List branches |
| GET | /branches/:id/appointment-slots | Public/User | View slots |
| POST | /appointments | User | Book own appointment |
| GET | /appointments/me | User | List own appointments |
| GET | /appointments/:id | Owner/BB | Read permitted appointment |
| POST | /appointments/:id/cancel | Owner/BB | Cancel under policy |
| POST | /appointments/:id/reschedule | Owner/BB | Reschedule under policy |

### 6.3 Blood bank operations

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | /bb/donors | BB | Search donors within scope |
| POST | /bb/appointments/:id/check-in | BB | Check in donor |
| POST | /bb/appointments/:id/assessments | Clinical permission | Record assessment |
| POST | /bb/donations | BB permission | Record collection |
| GET | /bb/donations/:id | BB | Read donation |
| POST | /bb/donations/:id/units | BB permission | Register collected unit(s) |
| POST | /bb/units/:id/samples | Lab permission | Register sample |
| POST | /bb/samples/:id/test-runs | Lab permission | Record test run |
| POST | /bb/components/:id/test-results | Lab permission | Record component test |
| POST | /bb/components/:id/release-decisions | Release permission | Release, reject or quarantine |
| GET | /bb/inventory | Inventory permission | Search scoped inventory |
| GET | /bb/inventory/:id | Inventory permission | Read component traceability |
| POST | /bb/inventory/reservations | Inventory permission | Reserve eligible components |
| POST | /bb/inventory/adjustments | Inventory permission | Request adjustment |
| POST | /bb/inventory/adjustments/:id/approve | Separate approver | Approve adjustment |
| POST | /bb/requests/:id/reviews | Review permission | Review request |
| POST | /bb/issues | Issue permission | Prepare issue |
| POST | /bb/issues/:id/authorize | Issue approver | Authorize issue |
| POST | /bb/issues/:id/record | Issue permission | Record physical issue |
| POST | /bb/dispatches | Dispatch permission | Create dispatch |
| POST | /bb/dispatches/:id/confirm-delivery | Authorized receiver | Record delivery confirmation |

### 6.4 Public and hospital requests

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | /public/blood-requests | User | Submit public request |
| GET | /public/blood-requests | User | List own requests |
| GET | /public/blood-requests/:id | Owner | Track own request |
| POST | /public/blood-requests/:id/cancel | Owner | Request cancellation |
| POST | /hospital/requests | Hospital | Submit hospital request |
| GET | /hospital/requests | Hospital | List own hospital requests |
| GET | /hospital/requests/:id | Hospital | Read own request |
| POST | /hospital/requests/:id/cancel | Hospital | Request cancellation |
| POST | /hospital/requests/:id/receipt | Hospital | Confirm receipt if authorized |

### 6.5 ERP/HIS integration

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | /integrations/oauth/token | Client authentication | Issue scoped token |
| POST | /integrations/hospital/requests | requests:create | Submit ERP/HIS request |
| GET | /integrations/hospital/requests/:id | requests:read | Track request |
| POST | /integrations/hospital/requests/:id/cancel | requests:cancel | Request cancellation |
| GET | /integrations/inventory/availability | availability:read | Informational availability |
| GET | /integrations/events | Approved client scope | Read event/delivery status |

## 7. Representative payloads

Examples are illustrative and use synthetic identifiers. Clinical fields and required documentation need domain approval.

### 7.1 Book an appointment

POST /api/v1/appointments

~~~json
{
  "branchId": "a21c3f6b-28e1-4f93-b10c-123456789abc",
  "slotId": "d8b3c5a1-08e8-45d4-a98f-123456789abc",
  "notes": "Optional scheduling note"
}
~~~

The authenticated user determines donor ownership. Validate slot capacity and donor conflicts transactionally. The client cannot set appointment status or coordinator.

### 7.2 Submit a hospital request

POST /api/v1/hospital/requests

~~~json
{
  "externalReference": "HIS-REQ-2026-00421",
  "urgency": "ROUTINE",
  "requiredBy": "2026-12-20T10:00:00+05:30",
  "patientReference": "HOSPITAL-LOCAL-REF-001",
  "items": [
    {
      "componentTypeCode": "APPROVED_COMPONENT_CODE",
      "bloodGroup": "A",
      "rhType": "POSITIVE",
      "requestedUnits": 2
    }
  ]
}
~~~

Derive hospital organization from authenticated membership/client, never from an untrusted organization ID in the payload. Minimize patient data; a hospital-local patient reference is illustrative and must be governed by approved privacy policy.

### 7.3 Submit a public request

POST /api/v1/public/blood-requests

~~~json
{
  "preferredBloodBankBranchId": "a21c3f6b-28e1-4f93-b10c-123456789abc",
  "urgency": "URGENT",
  "requiredBy": "2026-12-20T10:00:00+05:30",
  "patientReference": "REQUESTER-LOCAL-REF",
  "items": [
    {
      "componentTypeCode": "APPROVED_COMPONENT_CODE",
      "bloodGroup": "A",
      "rhType": "POSITIVE",
      "requestedUnits": 1
    }
  ]
}
~~~

A public request is not a clinical order or a guarantee of supply. It enters an approved verification/review workflow and is bound to the authenticated requester.

### 7.4 Reserve stock

POST /api/v1/bb/inventory/reservations

~~~json
{
  "requestItemId": "b21c3f6b-28e1-4f93-b10c-123456789abc",
  "componentIds": [
    "c21c3f6b-28e1-4f93-b10c-123456789abc"
  ]
}
~~~

Re-check eligibility, release, expiry, recall, branch, and reservation state inside a MySQL transaction with row locks. Reservation is not issue. Initial behavior should be all-or-nothing per command unless partial reservation is explicitly approved.

## 8. Idempotency and concurrency

For retryable create/command endpoints, require an Idempotency-Key header:
- Client generates a high-entropy key and reuses it for retries of the same logical command.
- Store key, principal/client scope, request hash, outcome, and resource reference.
- Same key and same request hash returns the original outcome.
- Same key and different request hash returns 409 IDEMPOTENCY_CONFLICT.
- Define retention and prevent cross-organization key reuse.

Idempotency does not replace MySQL row locks, unique constraints, or transaction-level validation for inventory reservation and issue.

## 9. Webhooks and events

Initial event catalogue:
- donor.appointment.booked
- donor.appointment.updated
- donation.collected
- component.quarantined
- component.released
- component.recalled
- blood_request.submitted
- blood_request.status_changed
- stock.reserved
- stock.reservation_expired
- blood_issue.authorized
- dispatch.created
- delivery.confirmed

Example event:
~~~json
{
  "id": "d21c3f6b-28e1-4f93-b10c-123456789abc",
  "type": "blood_request.status_changed",
  "version": 1,
  "occurredAt": "2026-12-19T05:00:00Z",
  "resource": {
    "type": "blood_request",
    "id": "e21c3f6b-28e1-4f93-b10c-123456789abc"
  },
  "data": {
    "status": "UNDER_REVIEW"
  }
}
~~~

Webhook requirements:
- Sign payloads using HMAC with a per-endpoint secret and timestamp/signature headers.
- Consumers verify signatures and reject stale/replayed deliveries.
- Delivery is at-least-once; consumers deduplicate by event ID.
- Retry transient failures with exponential backoff and jitter.
- Minimize donor/patient data in payloads.
- Defend against SSRF, DNS rebinding, private/link-local/metadata targets, and unsafe redirects.

## 10. Security and operations

- Enforce permissions and organization/branch scope in backend services.
- Validate body, path, query, and headers with Zod.
- Rate-limit authentication, public requests, appointment booking, and integration clients.
- Apply CSRF protection for cookie-authenticated state changes.
- Keep secrets out of source control and logs.
- Restrict CORS to approved portal origins.
- Validate upload size, content type, file signature, and malware scan status.
- Audit privileged reads and high-risk transitions.
- Define consent, retention, correction, and deletion with legal/compliance owners.
- Publish support, uptime, and deprecation policies for hospital integrations.

## 11. OpenAPI delivery checklist

- [ ] Create an OpenAPI 3.x file for released endpoints.
- [ ] Define reusable schemas, security schemes, pagination, and error responses.
- [ ] Document required scopes and tenant ownership for every operation.
- [ ] Define idempotency behavior and retention.
- [ ] Define webhook signatures, retries, versions, and delivery status.
- [ ] Use synthetic data in examples.
- [ ] Validate the specification in CI and publish Swagger UI.
- [ ] Add contract tests for validation, authorization, tenant isolation, and conflicts.
- [ ] Version and communicate breaking changes.

## 12. Related documents

- [High-Level Design](./HIGH_LEVEL_DESIGN.md)
- [Low-Level Design](./LOW_LEVEL_DESIGN.md)
- [Database ER Diagram](./DATABASE_ER_DIAGRAM.md)
- [Role and Permission Matrix](./ROLE_PERMISSION_MATRIX.md)


## 12. Implemented API surface (current repository)

The Express implementation is versioned under /api/v1. In addition to the identity, organization, donor, appointment and collection endpoints described above, the current operations route group includes:

| Method | Route | Capability |
|---|---|---|
| POST | /operations/requests | Submit a public or hospital request |
| GET | /operations/requests/me | List own requests |
| GET | /operations/requests/hospital | List requests for selected hospital organization |
| GET | /operations/requests/queue | Branch-scoped blood-bank queue |
| POST | /operations/requests/{publicId}/assign | Assign request to selected branch |
| POST | /operations/requests/{publicId}/review | Record request decision |
| POST | /operations/reservations | Reserve an explicitly selected released component |
| GET | /operations/inventory | Read branch inventory |
| POST | /operations/inventory/locations | Create inventory location |
| POST | /operations/inventory/movements | Move a component between branch locations |
| GET/POST | /operations/laboratory/samples | List/register laboratory samples |
| GET | /operations/laboratory/test-catalog | Read active approved test catalogue |
| POST | /operations/laboratory/samples/{samplePublicId}/tests | Record a sample test run |
| POST | /operations/laboratory/test-runs/{runPublicId}/review | Independently review a sample test run |
| GET | /operations/components | List branch components |
| POST | /operations/components/process | Process collected unit into quarantine |
| GET/POST | /operations/components/{publicId}/tests | Read/record component tests |
| POST | /operations/components/{publicId}/tests/{resultPublicId}/review | Independently review a component test |
| POST | /operations/components/release | Record authorized release decision |
| GET/POST | /operations/issues | List/prepare issues |
| POST | /operations/issues/{publicId}/authorize | Second-person issue authorization |
| POST | /operations/issues/{publicId}/record | Record issue |
| POST | /operations/dispatches | Create dispatch |
| PATCH | /operations/dispatches/{publicId}/status | Record dispatch handover/status |
| POST | /operations/dispatches/{publicId}/delivery | Confirm delivery as an authorized member of the requesting hospital |

The machine-readable OpenAPI contract is backend/openapi.yaml. Every organization/branch operation requires matching context headers and explicit role permissions. Delivery confirmation uses the requesting hospital organization scope.

## 13. Current integration boundaries

The database contains API-client, idempotency, webhook, document, notification, audit and outbox structures. Sandbox API-client lifecycle, bcrypt-hashed client secrets, rotation/revocation, explicit scopes and idempotent ERP/HIS hospital request submit/read endpoints are implemented. Production secrets-vault integration, webhook delivery workers, external notification providers, document storage/scanning, full audit-event population and automated outbox processing are not yet implemented as connected services. Do not interpret those schema objects as live integrations.

The role-permission matrix is a proposed governance baseline. Migrations do not automatically grant roles permissions. Development-only bootstrap and role grant scripts are under database/seed and must never be used in production.


### Item-level clinical allocation review

Before reserving a component, an authorized clinical reviewer must record an item-level decision using:

- POST /api/v1/operations/requests/{publicId}/items/{itemPublicId}/clinical-review

The request must already have an operational approval. The clinical allocation reviewer must be different from the operational reviewer and must provide a policy version. A later rejection supersedes an earlier approval. Reservation is blocked until the latest item-level clinical allocation review is APPROVE. This is an explicit human authorization record; the platform does not calculate compatibility.
