# Blood Bank Management System — Database ER Diagram

Related: [HLD](./HIGH_LEVEL_DESIGN.md) · [LLD](./LOW_LEVEL_DESIGN.md)

Status: Logical model for MySQL 8.0+ InnoDB, with SQL migrations V001-V009 committed. The ER diagram describes the full target data model; the versioned migration scripts are the executable schema artifacts. The scripts have not yet been confirmed against the user's MySQL instance. Clinical and regulatory owners must approve domain-specific rules before production.

## 1. Core entity relationships

~~~mermaid
erDiagram
    USERS ||--o{ ORGANIZATION_MEMBERSHIPS : joins
    ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERSHIPS : has
    USERS ||--o{ USER_ROLE_ASSIGNMENTS : receives
    ROLES ||--o{ USER_ROLE_ASSIGNMENTS : assigned
    ROLES ||--o{ ROLE_PERMISSIONS : grants
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : included
    ORGANIZATIONS ||--o| BLOOD_BANKS : specializes
    ORGANIZATIONS ||--o| HOSPITALS : specializes
    ORGANIZATIONS ||--o{ BLOOD_BANK_BRANCHES : operates
    HOSPITALS ||--o{ HOSPITAL_DEPARTMENTS : contains
    USERS ||--o| DONORS : may_have
    DONORS ||--o{ DONOR_CONSENTS : grants
    DONORS ||--o{ DONOR_APPOINTMENTS : books
    BLOOD_BANK_BRANCHES ||--o{ DONOR_APPOINTMENT_SLOTS : offers
    DONOR_APPOINTMENT_SLOTS ||--o{ DONOR_APPOINTMENTS : schedules
    BLOOD_BANK_BRANCHES ||--o{ DONOR_APPOINTMENTS : hosts
    DONORS ||--o{ DONOR_ASSESSMENTS : assessed
    DONOR_APPOINTMENTS o|--o{ DONOR_ASSESSMENTS : may_reference
    USERS ||--o{ DONOR_CONSENTS : captures
    DONORS ||--o{ DONATIONS : makes
    DONATIONS ||--o{ COLLECTED_UNITS : yields
    COLLECTED_UNITS ||--o{ LAB_SAMPLES : sampled
    LAB_SAMPLES ||--o{ LAB_TEST_RUNS : tested
    LAB_TEST_CATALOG ||--o{ LAB_TEST_RUNS : defines
    COLLECTED_UNITS ||--o{ COMPONENTS : processed_into
    COMPONENTS ||--o{ COMPONENT_TEST_RESULTS : tested
    COMPONENTS ||--o{ COMPONENT_RELEASE_DECISIONS : receives
    ORGANIZATIONS ||--o{ INVENTORY_LOCATIONS : owns
    BLOOD_BANK_BRANCHES ||--o{ INVENTORY_LOCATIONS : contains
    COMPONENTS ||--o{ INVENTORY_MOVEMENTS : moved
    INVENTORY_LOCATIONS ||--o{ INVENTORY_MOVEMENTS : source
    USERS ||--o{ BLOOD_REQUESTS : submits
    ORGANIZATIONS ||--o{ BLOOD_REQUESTS : requests_or_fulfils
    BLOOD_REQUESTS ||--|{ BLOOD_REQUEST_ITEMS : contains
    BLOOD_REQUESTS ||--o{ REQUEST_STATUS_HISTORY : records
    BLOOD_REQUESTS ||--o{ REQUEST_REVIEWS : reviewed
    BLOOD_REQUEST_ITEMS ||--o{ STOCK_RESERVATIONS : reserves
    COMPONENTS ||--o{ STOCK_RESERVATIONS : held_for
    BLOOD_REQUESTS ||--o{ BLOOD_ISSUES : fulfilled_by
    BLOOD_ISSUES ||--|{ ISSUE_LINES : contains
    BLOOD_REQUEST_ITEMS ||--o{ ISSUE_LINES : fulfils
    COMPONENTS ||--o| ISSUE_LINES : issued_once
    BLOOD_ISSUES ||--o{ DISPATCHES : dispatched
    DISPATCHES ||--o{ DELIVERY_CONFIRMATIONS : confirmed
    ORGANIZATIONS ||--o{ API_CLIENTS : owns
    API_CLIENTS ||--o{ API_CLIENT_SECRETS : authenticates
    API_CLIENTS ||--o{ IDEMPOTENCY_RECORDS : deduplicates
    ORGANIZATIONS ||--o{ WEBHOOKS : subscribes
    WEBHOOKS ||--o{ WEBHOOK_DELIVERIES : delivers
    USERS ||--o{ NOTIFICATIONS : receives
    NOTIFICATIONS ||--o{ NOTIFICATION_DELIVERIES : attempts
    USERS ||--o{ AUDIT_LOGS : acts
    API_CLIENTS ||--o{ AUDIT_LOGS : acts
    ORGANIZATIONS ||--o{ AUDIT_LOGS : scopes
~~~

## 2. Donation-to-distribution traceability

~~~mermaid
flowchart TD
    A[Donor] --> B[Donation]
    B --> C[Collected unit]
    C --> D[Lab sample and test runs]
    C --> E[Component processing]
    E --> F[Component test results]
    F --> G{Authorized release decision}
    G -->|Released| H[Available inventory]
    G -->|Not released| I[Quarantine or reject]
    H --> J[Reservation]
    J --> K[Issue line]
    K --> L[Blood issue]
    L --> M[Dispatch]
    M --> N[Delivery confirmation]
    E --> O[Append-only movement ledger]
~~~

A component is not available merely because collection or test entry is complete. Release requires an authorized decision under an approved protocol. Reservation, issue, dispatch, and delivery are separate lifecycle events.

## 3. Request fulfillment

~~~mermaid
flowchart LR
    A[Public user] --> C[Blood request]
    B[Hospital user or ERP] --> C
    C --> D[Request items]
    D --> E[Review and approval]
    E --> F[Stock reservations]
    F --> G[Issue lines]
    G --> H[Issue and dispatch]
    H --> I[Delivery confirmation]
    C --> J[Append-only status history]
~~~

A request may contain multiple independently fulfillable items and may be partially fulfilled. One request can be fulfilled through multiple issue records.

## 4. Cardinality and integrity rules

| Relationship | Rule |
|---|---|
| User to donor | At most one donor profile per user |
| Organization to branch | A blood bank may operate multiple branches |
| Donor to donation | One donor may have many historical donations |
| Donation to collected unit | One donation may yield units only as approved by collection procedures |
| Collected unit to component | Processing may create multiple distinct components |
| Component to reservation | Historical reservations allowed; at most one active reservation |
| Component to issue line | A component may be issued at most once |
| Request to items | One or more independently fulfillable items |
| Request item to issue lines | Multiple components may fulfill an item |
| Organization to API client | Client belongs to exactly one organization |

## 5. Tenant and branch boundaries

- Every blood-bank operational record carries its owning organization and, where applicable, branch.
- A hospital request identifies the requesting hospital separately from the fulfilling blood bank.
- Memberships and role assignments are organization-scoped; branch roles must reference a branch owned by that organization.
- Enforce tenant scope in backend services and repository queries, not just portal navigation.
- Cross-organization transfers remain disabled until governance, licensing, custody, and receipt controls are approved.

## 6. Migration implementation status

- V001 creates the identity and access tables listed in the status note above and seeds the 14 built-in platform/organization role records plus the permission catalogue.
- V002 creates blood_banks, blood_bank_branches, hospitals, and hospital_departments; it adds nullable branch_id to user_role_assignments.
- V003 creates donors, donor_consents, donor_appointment_slots, donor_appointments, and donor_assessments.
- V001 intentionally does not populate `role_permissions`; permission grants remain pending formal approval of the role/permission matrix.
- The V002 composite foreign key on (branch_id, organization_id) guarantees that a selected branch belongs to the role assignment's organization. The application must additionally validate organization type and role compatibility.
- V004 creates donations and collected_units, with branch/organization and optional appointment donor/branch integrity.
- V005 creates lab_samples, lab_test_catalog, lab_test_runs, components, component_test_results, and component_release_decisions.
- V006 creates inventory_locations, inventory_movements, inventory_adjustments, and inventory_transfers/lines; components gain a storage-location reference.
- V007 creates blood_requests, blood_request_items, request_status_history, request_reviews, and stock_reservations.
- V008 creates blood_issues, issue_lines, dispatches, and delivery_confirmations.
- V009 creates API integration records, webhooks, documents, notifications, audit_logs, and outbox_events.
- The migration scripts are committed but not yet executed or integration-tested against a MySQL server. Apply in order in a development database first.

## 7. MySQL implementation notes

- Use InnoDB foreign keys with matching data types and unsignedness.
- Use internal BIGINT UNSIGNED keys and public UUID identifiers for API resources.
- Use RESTRICT for historical business records; do not cascade-delete donations, components, requests, issues, movements, or audit records.
- Use unique issue-line component constraints and transactional active-reservation controls.
- Add tenant-aware composite indexes and validate query plans with EXPLAIN.
- Model corrections through compensating records rather than rewriting ledger history.

## 8. Related documents

- [High-Level Design](./HIGH_LEVEL_DESIGN.md)
- [Low-Level Design](./LOW_LEVEL_DESIGN.md)
- [Role and Permission Matrix](./ROLE_PERMISSION_MATRIX.md)
- [API Specification](./API_SPECIFICATION.md)
