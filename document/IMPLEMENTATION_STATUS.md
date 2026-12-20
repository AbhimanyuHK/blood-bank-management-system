# Implementation status and release boundaries

## Implemented in the repository

### Foundation
- JavaScript-only Next.js, Express and MySQL stack.
- SQL migration runner, versioned V001–V015 migrations, transaction-oriented services and environment validation.
- JWT access token, rotating refresh token cookie, authentication, tenant context, permission middleware and request validation.
- Jest/Supertest tests and manual GitHub Actions validation.

### Public and donor workflows
- Registration/sign-in/session restoration.
- Donor self-service profile with verified fields protected from self-edit.
- Appointment slot discovery, booking, cancellation and personal history.
- Branch appointment coordination, check-in state transitions and protocol-versioned assessment capture.
- Collection records with collected units starting in quarantine.

### Blood-bank operational workflows
- Organization/branch onboarding and lifecycle; memberships and role assignments.
- Laboratory sample registration and test run capture, independent review and audit fields.
- Component processing into quarantine; verified blood-group provenance; component test entry/review; guarded release decision.
- Inventory locations, component movement and traceable movement records.
- Public/hospital requests, branch assignment, operational review and request status history.
- Item-level clinical allocation review under a recorded policy version, separate from operational request review; reservation is blocked until the latest review is APPROVE.
- Explicit component reservations for approved request items; request fulfilment is counted only at issue.
- Issue preparation, different-user authorization and issue recording.
- Dispatch creation/status and hospital-organization-scoped delivery confirmation.

### Frontend
- Donor and personal workspace.
- Public/hospital request form and request tracking.
- Branch operations workspace using organization and branch public UUID context.
- Hospital sandbox API client lifecycle (create/list/rotate/revoke), bcrypt-hashed client secrets and scoped ERP/HIS request submit/read endpoints with idempotency-key replay protection.

## Intentionally not automatic

- Role grants are not applied by migrations. A development-only sample matrix is provided separately.
- New user accounts remain pending verification; the development bootstrap is local-only.
- Laboratory test catalogue entries are not invented or seeded with assumed clinical values.
- Component release requires an active required-test catalogue, independently accepted component test reviews and a distinct authorized release actor.

## Not yet integrated as live external services

- Email/SMS account verification and notification delivery.
- Production OAuth2/mTLS or managed-identity support and secrets-vault integration beyond the implemented sandbox client credentials.
- Webhook delivery/retry worker, signature delivery and outbound destination safety enforcement.
- Private object storage, malware scanning and document access service.
- Full audit-event population across every domain mutation, notification/outbox workers, production monitoring/alerting, backup automation, restore drills, incident response and deployment infrastructure.
- Complete polished visual organization/member administration screens; organization administration is currently API-driven.

## Clinical and regulatory release gate

The platform must not be used to make autonomous donor eligibility, laboratory interpretation, compatibility, prioritization, component release or transfusion decisions. Those policies must be configured and approved by qualified blood-bank professionals. The application captures explicit authorized decisions and maintains traceability; it does not infer clinical suitability.

A green software CI run is not a clinical, regulatory or production-security certification.
