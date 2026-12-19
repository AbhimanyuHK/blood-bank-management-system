# Blood Bank Management System — High-Level Design

| Attribute | Decision |
|---|---|
| Version | 1.0 |
| Architecture | Modular monolith |
| Language | JavaScript only; no TypeScript |
| Frontend | Next.js |
| Backend | Node.js + Express.js |
| Database | MySQL 8.0+ with InnoDB |
| Database access | Version-controlled raw MySQL SQL scripts; `mysql2` driver from JavaScript |
| API | REST + OpenAPI / Swagger |
| Validation | Zod |
| Authentication | JWT access tokens + securely managed refresh tokens |
| Cache | Redis |
| Styling | Tailwind CSS |
| Testing | Jest + Supertest |
| Quality | ESLint + Prettier |
| Deployment | Docker |

## 1. Purpose and vision

The Blood Bank Management System (BBMS) is a centralized platform connecting:

1. **Public users and donors** — people can register as potential donors, book donation appointments, submit public blood requests, and track their activity.
2. **Blood bank organizations** — authorized teams manage donor coordination, collection, testing, component processing, inventory, reservations, issue, and distribution.
3. **Hospitals** — authorized hospital users submit and track requests through a hospital portal or integrate their ERP, HIS, or other systems through APIs.

The blood bank is the operational authority for blood collection, testing, inventory, and distribution. The system is intended to support multiple blood bank organizations and branches.

## 2. Goals and scope

### Goals
- Support public donor registration and appointment scheduling.
- Support public blood requests and hospital blood requests.
- Manage multiple blood banks, branches, hospitals, and their users.
- Manage collection, testing, component processing, inventory, and distribution.
- Maintain end-to-end traceability for every donation and resulting component.
- Provide organization-scoped role-based access control.
- Provide secure APIs and webhooks for hospital system integration.
- Provide notifications, reports, and audit history.

### Initial scope
The initial release includes responsive web portals, core blood bank operations, public and hospital request workflows, MySQL persistence, REST APIs, integration controls, reporting, and audit.

Native mobile applications, replacement of hospital ERP/HIS/EMR systems, and autonomous clinical decision-making are outside the initial scope.

## 3. User groups and roles

### Public users
A public user has a standard account and no administrative privileges. The same account can:
- Maintain a profile and register a separate donor profile.
- Book an appointment at a selected blood bank or branch.
- View appointment and donation history.
- Submit a public blood request and track its status.
- Receive notifications.

A donor profile is a business record linked to a user account. Registration or an appointment does not establish medical eligibility or confirm a completed donation.

### Blood bank roles

| Role | Responsibilities |
|---|---|
| Blood Bank Admin | Manage blood bank, branches, staff, configuration, and operations |
| Blood Bank Staff | Perform permitted daily operational tasks |
| Donor Coordinator | Manage donor enquiries and appointments |
| Medical Officer | Perform or authorize clinical assessments and decisions |
| Laboratory Technician | Record tests and processing activities |
| Inventory Manager | Manage locations, stock movements, reservations, and reports |
| Dispatch Staff | Prepare authorized issues and record dispatch/delivery |
| Compliance / Auditor | Review audit records, traceability, and compliance reports |

Users may hold multiple roles where explicitly authorized. High-risk actions may require specific permissions or separate authorization.

### Hospital roles

| Role | Responsibilities |
|---|---|
| Hospital Admin | Manage hospital profile, users, and integration access |
| Hospital Coordinator | Coordinate requests and follow up |
| Doctor | Initiate or authorize patient-related requirements under hospital policy |
| Hospital Staff | Submit and track requests within assigned permissions |
| Hospital Inventory Staff | Record receipt and hospital-side inventory information |

Hospital users must only access their own organization's data and authorized operations.

### Platform administration
A Platform Super Admin manages platform-wide configuration and organization onboarding controls. This role is distinct from a Blood Bank Admin, who manages only their blood bank organization and permitted branches.

## 4. High-level architecture

The initial backend will be a **modular monolith**. Business capabilities have clear module boundaries but run as one backend application. This avoids premature microservice complexity while allowing future extraction if scale or operational needs justify it.

### Logical architecture

```mermaid
flowchart TB
    PUB[Public portal]
    HOSP[Hospital portal]
    BB[Blood bank portal]
    ERP[Hospital ERP / HIS]

    PUB --> API
    HOSP --> API
    BB --> API
    ERP --> API

    API[Express.js REST API]

    API --> IAM[Identity and access]
    API --> ORG[Organization management]
    API --> DON[Donors and appointments]
    API --> COL[Donation and collection]
    API --> LAB[Laboratory and processing]
    API --> INV[Inventory]
    API --> REQ[Blood requests]
    API --> DIST[Issue and distribution]
    API --> INT[Integrations]
    API --> REP[Reporting and audit]

    IAM --> DB[(MySQL)]
    ORG --> DB
    DON --> DB
    COL --> DB
    LAB --> DB
    INV --> DB
    REQ --> DB
    DIST --> DB
    INT --> DB
    REP --> DB

    API --> CACHE[(Redis)]
    API --> JOBS[Background workers]
    JOBS --> NOTIFY[Email and SMS]
    INT --> HOOK[Hospital webhooks]
    API --> FILES[Private document storage]
```

### Portal experiences
- **Public portal:** donor registration, appointments, public requests, and tracking.
- **Blood bank portal:** administration and operational workflows.
- **Hospital portal:** hospital users, requests, tracking, and integration configuration.

The portals may share one Next.js codebase and reusable components. The backend must enforce authorization on every protected operation; hiding a frontend screen is not a security control.

## 4.1 Recommended repository structure

The repository will use a SQL-first layout. Keep database objects in readable, version-controlled SQL files. The current `database/00_create_database.sql` remains the database bootstrap script; subsequent schema changes are added as ordered migration files. Do not introduce raw SQL, another ORM, schema generators, or ORM migration tooling.

```text
blood-bank-management-system/
├── document/
│   ├── HIGH_LEVEL_DESIGN.md
│   ├── LOW_LEVEL_DESIGN.md
│   ├── DATABASE_ER_DIAGRAM.md
│   ├── ROLE_PERMISSION_MATRIX.md
│   └── API_SPECIFICATION.md
├── database/
│   ├── 00_create_database.sql
│   ├── migrations/
│   │   ├── V001__identity_and_access.sql
│   │   ├── V002__organizations_and_facilities.sql
│   │   ├── V003__donors_and_appointments.sql
│   │   ├── V004__donations_and_collection.sql
│   │   ├── V005__laboratory_and_components.sql
│   │   ├── V006__inventory_and_reservations.sql
│   │   ├── V007__blood_requests.sql
│   │   ├── V008__issue_and_distribution.sql
│   │   └── V009__integrations_audit_and_notifications.sql
│   ├── procedures/
│   ├── functions/
│   ├── triggers/
│   ├── views/
│   └── seed/
├── backend/
│   ├── src/
│   │   ├── config/
│   │   ├── database/       # mysql2 pool and SQL repositories
│   │   ├── modules/
│   │   ├── middleware/
│   │   ├── jobs/
│   │   └── app.js
│   ├── tests/
│   └── package.json
├── frontend/
│   ├── app/
│   ├── components/
│   └── package.json
├── .env.example
├── .gitignore
└── README.md
```

This is the target structure, not a claim that all application folders or migration files already exist. Create migration files in dependency order as the schema is designed and reviewed. Keep each migration immutable after it has been applied; add a new migration to correct or extend the schema. Track applied migrations in a small `schema_migrations` table maintained by a JavaScript migration runner or documented deployment process. Use explicit transactions where MySQL DDL behavior permits; MySQL DDL may implicitly commit, so migration scripts must be designed and tested accordingly.

## 5. Functional modules

1. **Identity and access management:** registration, authentication, password recovery, sessions, roles, permissions, organization memberships, branch assignments, and privileged-user MFA.
2. **Organization management:** blood bank organizations, branches, hospital onboarding, verification, profiles, and organization users.
3. **Donor management:** donor profiles, consent, contact details, appointment history, and donation history.
4. **Appointment management:** availability, scheduling, selected branch, coordinator assignment, reminders, and rescheduling.
5. **Donation and collection:** donor verification, collection events, unique donation and unit identifiers, staff attribution, and collection outcomes.
6. **Laboratory and processing:** sample identification, test definitions/results, component processing, quarantine, release, rejection, and discard.
7. **Inventory:** component-level stock, storage locations, expiry, stock movements, reservations, transfers, reconciliation, wastage, and recall.
8. **Blood requests:** public and hospital requests, verification, review, approval, rejection, reservation, partial fulfilment, and status history.
9. **Issue and distribution:** issue authorization, unit allocation, dispatch, transport, receipt confirmation, and chain of custody.
10. **Hospital and API integrations:** API clients, scopes, credentials, webhooks, usage monitoring, and sandbox access.
11. **Notifications:** appointment, request, dispatch, expiry, and operational alerts.
12. **Reports and audit:** collection, inventory, expiry, request, fulfilment, distribution, and audit reports.

## 6. Core workflows

### 6.1 Donation lifecycle

```mermaid
flowchart TD
    A[Public user registers donor profile] --> B[Books appointment]
    B --> C[Blood bank receives appointment]
    C --> D[Coordinator manages appointment]
    D --> E[Authorized donor assessment]
    E -->|Deferred / not eligible| F[Record outcome]
    E -->|Eligible| G[Collection]
    G --> H[Create donation and unit IDs]
    H --> I[Quarantine and testing]
    I --> J[Component processing]
    J --> K{Authorized release?}
    K -->|No| L[Quarantine / reject / discard]
    K -->|Yes| M[Available inventory]
```

An appointment is not a donation. A collection is not available inventory. Testing, processing, and authorized release are explicit lifecycle steps.

### 6.2 Public blood request
Submission → verification → blood bank review → availability assessment → approval/rejection → reservation where approved → issue → collection or delivery → completion.

### 6.3 Hospital blood request
Hospital portal or ERP → authenticated request → validation → blood bank review → availability assessment → approval → reservation → issue preparation → dispatch → hospital receipt confirmation → completion.

### 6.4 Inventory lifecycle
Collection → quarantine → testing → component processing → authorized release → available → reservation → issue → dispatch/receipt.

Other controlled outcomes include transfer, recall, expiry, discard, and adjustment. Every movement must be recorded.

## 7. High-level data architecture

MySQL is the relational system of record. Database structure is implemented only through reviewed, version-controlled SQL scripts. The following are logical entity/table candidates, not the final physical schema.

| Domain | Initial table candidates |
|---|---|
| Identity | users, roles, permissions, user_roles, refresh_tokens |
| Organizations | organizations, blood_banks, blood_bank_branches, hospitals, organization_users |
| Donors | donors, donor_appointments, donor_assessments, donor_consents |
| Donations | donations, blood_units, collection_records |
| Laboratory | laboratory_tests, test_results, component_processing |
| Components | blood_components, component_types |
| Inventory | inventory_locations, inventory_movements, stock_reservations, stock_adjustments |
| Requests | blood_requests, blood_request_items, request_status_history |
| Distribution | blood_issues, dispatches, delivery_confirmations |
| Integrations | api_clients, api_credentials, webhooks, webhook_deliveries, api_logs |
| Governance | audit_logs, notifications, documents |

### Data modelling principles
- A user account is separate from a donor profile.
- Organizations own operational data; memberships and permissions define access.
- One donation may result in multiple components.
- Each unit/component has a unique traceable identity.
- Requests and request items are separate entities.
- Inventory movements are an auditable ledger.
- Test results and release decisions are attributable to authorized personnel.
- Relevant records are associated with the responsible organization and, where applicable, branch.
- Sensitive personal and patient data is collected only when necessary.

### MySQL implementation principles
- Use InnoDB for transactional tables and foreign-key enforcement.
- Use primary keys, foreign keys, and unique constraints for integrity and identifiers.
- Index common query dimensions: organization, branch, status, blood group/component, and expiry.
- Use database transactions for reservation, issue, and inventory movement.
- Use row-level locking or equivalent concurrency controls when allocating stock.
- Store timestamps consistently in UTC and convert for display using the organization's timezone.
- Use appropriate decimal types for measured quantities; avoid floating-point types for exact quantities.
- Manage schema changes with version-controlled migrations.
- Use parameterized SQL queries through the `mysql2` driver and least-privilege database accounts.

Redis is only a supporting cache; it is not authoritative for inventory or request state.

## 8. API and hospital integration

The backend exposes versioned REST APIs under /api/v1. The following are illustrative endpoints; detailed contracts will be defined separately.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /api/v1/auth/token | Authenticate an approved integration client |
| POST | /api/v1/hospital/requests | Submit a hospital blood request |
| GET | /api/v1/hospital/requests | List the authenticated hospital's requests |
| GET | /api/v1/hospital/requests/:id | Retrieve an authorized request |
| GET | /api/v1/inventory/availability | Read permitted availability information |
| POST | /api/v1/hospital/requests/:id/cancel | Request cancellation subject to workflow rules |

Integration controls:
- OAuth 2.0 client credentials or an equivalent approved machine-to-machine mechanism.
- Organization identity and explicit scopes for each integration client.
- Secure credential storage, rotation, and revocation.
- TLS, rate limits, payload validation, and request-size limits.
- Idempotency keys to prevent duplicate requests on retries.
- Signed webhooks with retry and delivery tracking.
- OpenAPI documentation and a separate sandbox.
- Integration logs that avoid unnecessary sensitive personal or clinical data.

Availability APIs must not disclose donor identities or unauthorized patient information. An availability check is informational and does not reserve stock.

## 9. Security, privacy, and governance

- Enforce authentication and authorization on every protected backend operation.
- Apply role-based permissions with organization and branch scoping.
- Hash passwords using a modern password-hashing algorithm.
- Protect access and refresh tokens using secure client-appropriate practices.
- Use HTTPS in deployed environments.
- Encrypt sensitive data at rest and protect backups.
- Apply input validation, output encoding, and common web/API security controls.
- Audit sensitive reads and important writes.
- Restrict access to donor, patient, laboratory, and clinical information.
- Define consent, retention, correction, and deletion procedures.
- Separate operational administration from clinical authorization.
- Maintain backup, restore, incident response, and disaster recovery procedures.

The product must be reviewed against applicable Indian blood centre licensing, blood safety, and data protection requirements before real-world clinical use. Clinical eligibility, compatibility, testing, release, and issue rules must be validated by qualified domain experts and authorized personnel. The software does not replace clinical judgment or regulatory approval.

## 10. Non-functional requirements

- **Performance:** pagination, query indexes, suitable caching, and background processing for non-critical notifications and integrations.
- **Consistency:** transactional stock reservation and issue; prevent concurrent allocation of the same unit.
- **Reliability:** idempotent integration retries, state history, monitored backups, and tested restoration.
- **Scalability:** support multiple blood banks, branches, hospitals, and integration clients; keep modules loosely coupled.
- **Maintainability:** modular code, centralized validation/error handling, automated tests, versioned migrations, and API contracts.
- **Observability:** structured logs, health checks, error/latency monitoring, job monitoring, webhook metrics, and backup alerts.

## 11. Deployment view

Initial Dockerized logical components:
- Next.js frontend.
- Express.js API backend.
- MySQL on a private network, not publicly exposed.
- Redis cache.
- Background worker and job queue.
- Private object/document storage.
- Reverse proxy or load balancer.
- Centralized logging and monitoring.

Production secrets and credentials must be managed outside the Git repository. Backup and restore procedures must be tested. Capacity sizing and hosting topology will be finalized against traffic and availability requirements.

## 12. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Conflicting stock allocation | Transactional reservation, locking, idempotency, unit-level status |
| Unverified component becomes available | Quarantine and explicit authorized release |
| Cross-organization data exposure | Organization-scoped authorization and tenant-isolation tests |
| Duplicate ERP requests | Idempotency keys and external reference constraints |
| Missed webhook delivery | Signed webhooks, retries, delivery records, replay controls |
| Expired/recalled component allocated | Expiry checks, quarantine, recall controls |
| Premature architectural complexity | Modular monolith and phased delivery |
| Clinical/regulatory mismatch | Qualified domain and compliance review |

## 13. Delivery phases

1. Requirements confirmation, architecture, and access-control model.
2. MySQL ERD, schema, migrations, and reference data.
3. Authentication, users, organizations, and role permissions.
4. Donor profiles and appointment management.
5. Donation collection, laboratory, and component processing.
6. Component inventory, reservations, and stock movements.
7. Public and hospital request workflows.
8. Issue, dispatch, distribution, and receipt confirmation.
9. Hospital APIs, webhooks, and integration sandbox.
10. Notifications, reports, audit, security validation, and production readiness.

## 14. Decisions and items for detailed design

### Confirmed
- JavaScript only; no TypeScript.
- Next.js frontend; Node.js and Express.js backend.
- MySQL 8.0+ with InnoDB; version-controlled raw SQL scripts and the `mysql2` JavaScript driver.
- REST APIs documented with OpenAPI.
- Modular monolith initially.
- Public, blood bank, and hospital portal experiences.
- Public users can donate and request blood.
- Hospitals can request through the portal or authorized integrations.
- Blood bank operations control collection, testing, inventory, and distribution.

### To be finalized
- Whether the network consists of independent blood banks or a central authority coordinating multiple banks.
- Governance and approval for inter-bank stock transfers.
- Exact role-permission matrix and dual-authorization requirements.
- Clinical and regulatory workflow rules.
- Donor, patient, and request data requirements.
- Component catalog and validated allocation/compatibility rules.
- API contracts, webhook event catalog, and integration onboarding.
- Hosting, availability, recovery objectives, and capacity targets.

## 15. Conclusion

The BBMS is a multi-organization blood bank operations platform with public and hospital access channels and a secure integration layer. Its central responsibility is safe, auditable, traceable management from donor appointment and collection through testing, component release, inventory, request fulfilment, and distribution.

The modular monolithic architecture and JavaScript/MySQL technology stack provide a practical foundation for the first release while allowing the system to evolve as operational scale and integration requirements grow.
