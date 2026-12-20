# Blood Bank Management System — Low-Level Design

| Attribute | Value |
|---|---|
| Version | 1.0 |
| Parent document | [High-Level Design](./HIGH_LEVEL_DESIGN.md) |
| Status | Proposed implementation design; domain review required |
| Language | JavaScript only; no TypeScript |
| Frontend / backend | Next.js / Node.js + Express.js |
| Database access | MySQL 8.0+ InnoDB / raw SQL scripts with `mysql2` |
| API | REST with OpenAPI |
| Validation / cache | Zod / Redis |

## 1. Purpose and design principles

This document translates the HLD into an implementable design for the first release. It defines the data model, relationships, constraints, authorization approach, API resources, transaction boundaries, backend structure, and testing expectations.

This is a technical proposal, not a clinical protocol. Donor eligibility, laboratory testing, component release, compatibility, storage, transport, issue, and recall rules must be reviewed and approved by qualified blood-bank professionals and applicable authorities before production use.

Principles:
1. JavaScript only. No TypeScript source or build tooling.
2. Modular monolith with explicit module ownership.
3. MySQL is the system of record. Redis is never authoritative for inventory or request state.
4. User accounts, donor profiles, patient/request subjects, and organization memberships are separate concepts.
5. Support multiple independent blood bank organizations, branches, and hospital organizations.
6. Public users have no administrative privileges.
7. A donation, collected unit, and processed component are distinct records.
8. Requests can contain multiple lines and be partially fulfilled.
9. Stock allocation and issue must be concurrency-safe and auditable.
10. Clinical rules must be approved, versioned, and applied by authorized personnel.
11. Store timestamps in UTC; retain organization timezone for display and scheduling.
12. Expose public UUID identifiers in APIs, not internal numeric database keys.

## 2. Module ownership

| Module | Responsibility |
|---|---|
| identity | Users, credentials, sessions, roles, permissions |
| organizations | Organizations, blood banks, branches, hospitals, memberships |
| donors | Donor profiles, consent, assessments |
| appointments | Availability, slots, bookings, coordinator assignment |
| donations | Donation events, collection, collected units |
| laboratory | Samples, test catalog, test runs/results, release decisions |
| components | Component processing and component identities |
| inventory | Locations, stock ledger, reservations, transfers, adjustments |
| requests | Public/hospital requests, request lines, reviews, status history |
| distribution | Issues, issue lines, dispatches, delivery confirmations |
| integrations | API clients, credentials, idempotency, webhooks |
| notifications | Notification records and delivery attempts |
| audit | Append-only audit events |
| reporting | Operational read models and reports |

Request flow: Express middleware → authentication → organization/branch authorization → Zod validation → controller → application service → SQL repository (`mysql2`) → MySQL transaction → audit/outbox event → response. Controllers must not contain business rules. External HTTP calls must not run inside database transactions.

## 3. Tenancy, users, and access control

### 3.1 Organization model

Use a common organizations table with organization_type values BLOOD_BANK or HOSPITAL. Blood bank and hospital profile tables extend the organization. A blood bank has one or more branches. Hospital departments are optional.

Every tenant-owned record carries organization_id and, where applicable, branch_id. A hospital request belongs to the requesting hospital. Stock and fulfilment belong to the supplying blood bank. V002 implements blood-bank and hospital profile tables, blood-bank branches, and hospital departments. Role assignments may optionally be branch-scoped; the composite foreign key ensures the branch belongs to the same organization_id recorded on the assignment. Organization-type/profile consistency and role-to-organization compatibility remain service-layer authorization checks.

### 3.2 User model

The users table stores common identity and authentication data. Donor-specific data belongs in donors and links to a user. Staff access is granted through organization memberships and scoped role assignments. A person may be both a donor and staff member, but those capabilities remain separate.

Public blood requests may be submitted by a public user. Do not require every patient to have a platform account. Minimize patient information and use a request-specific patient reference unless a reviewed workflow requires more.

### 3.3 Role codes

Platform: PLATFORM_SUPER_ADMIN.

Blood bank: BLOOD_BANK_ADMIN, BLOOD_BANK_STAFF, DONOR_COORDINATOR, MEDICAL_OFFICER, LAB_TECHNICIAN, INVENTORY_MANAGER, DISPATCH_STAFF, COMPLIANCE_AUDITOR.

Hospital: HOSPITAL_ADMIN, HOSPITAL_COORDINATOR, DOCTOR, HOSPITAL_STAFF, HOSPITAL_INVENTORY_STAFF.

Roles are permission bundles. Assign them to users within an organization and optionally a branch. Platform roles are platform-scoped. Hospital users must only access their hospital data; blood bank users must only access their blood bank and assigned branches.

### 3.4 Initial permission matrix

Legend: M = manage; C = create/update within assigned workflow; R = read; A = approve/authorize; own = own records; — = no default access. This matrix requires business and clinical sign-off.

| Capability | BB Admin | BB Staff | Coordinator | Medical Officer | Lab Tech | Inventory | Dispatch | Auditor | Hospital Admin | Hospital Staff/Doctor | Public |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Manage BB organization/branches | M | — | — | — | — | — | — | R | — | — | — |
| Manage BB memberships | M | — | — | — | — | — | — | R | — | — | — |
| Donor profile/appointment | R | C | C | R | — | — | — | R | — | — | own |
| Donor assessment | R | — | — | A/C | — | — | — | R | — | — | own summary |
| Collection record | R | C | C | R | — | — | — | R | — | — | own history |
| Laboratory results | R | — | — | R/A by policy | C | — | — | R | — | — | — |
| Component release | — | — | — | A if designated | C only if allowed | — | — | R | — | — | — |
| Inventory locations | M | — | — | — | — | M | R | R | — | — | — |
| Stock reservation | A/delegated | C | — | — | — | C/A | R | R | — | — | — |
| Public request review | A | C | C | A if clinically required | — | R | — | R | — | — | submit/track own |
| Submit hospital request | — | — | — | — | — | — | — | — | M | C | — |
| Issue/dispatch | A | — | — | A if required | — | C | C | R | — | — | — |
| Confirm hospital receipt | — | — | — | — | — | — | — | R | M | C | — |
| API client configuration | M | — | — | — | — | — | — | R | M for own hospital | — | — |

A person must not approve their own high-risk action where policy requires dual control. Test entry, release authorization, stock adjustment, issue authorization, and dispatch confirmation should be separately permissioned as required. Super Admin does not automatically receive clinical privileges.

## 4. MySQL conventions

- Engine: InnoDB; charset: utf8mb4.
- Table and column names: snake_case; tables plural.
- Internal PK: BIGINT UNSIGNED AUTO_INCREMENT.
- Public identifier: CHAR(36) UUID, unique; BINARY(16) may be chosen consistently instead.
- Foreign keys use matching types and unsignedness.
- Status/type values use VARCHAR plus application validation and database CHECK constraints where supported; avoid rigid MySQL ENUM when values evolve.
- Timestamps: DATETIME(3), UTC, with created_at and updated_at.
- Exact measurements use reviewed DECIMAL precision; never FLOAT/DOUBLE for exact quantities.
- Soft delete only where retention policy permits. Clinical, inventory, request, issue, and audit records should normally be voided/status-transitioned, not physically deleted.
- Use RESTRICT for historical/business foreign keys. CASCADE only for safe dependent configuration mappings.
- Deactivate users, organizations, memberships, and catalog records instead of deleting them.

## 4.1 SQL script and JavaScript database access

The database is managed exclusively through raw MySQL SQL scripts. Do not introduce an ORM or ORM-managed schema migration framework.

- `database/00_create_database.sql` creates the `blood_bank` database and `schema_migrations` ledger; it remains the first setup script.
- `V001__identity_and_access.sql` creates the first identity/access tables and seeds role and permission catalogues. It does not assign permissions to roles; grants require approval of the role/permission matrix.
- Ordered schema changes live under `database/migrations/`. V001-V009 are implemented as SQL files: identity/access; organizations/facilities; donors/appointments; donations/collection; laboratory/components; inventory/movements/transfers; requests/reservations; issue/distribution; integrations/audit/documents/notifications.
- V004 enforces donation branch/organization scope and, when an appointment is supplied, donor and branch consistency. Collected units default to QUARANTINED.
- V005 creates lab samples, versioned test catalogue entries, test runs, components, component test results, and release-decision history. Components default to QUARANTINED.
- V006 creates branch-scoped inventory locations, movements, adjustments, and transfer records; it adds the component storage-location reference.
- V007 creates public/hospital requests, request items, review/status history, and stock reservations. A generated unique active-component key prevents two ACTIVE reservations for one component.
- V008 creates issue, issue-line, dispatch, and delivery-confirmation records. A component can appear in at most one issue line.
- V009 creates API clients/scopes/secrets, idempotency, webhooks, private document metadata, notifications, audit logs, and the transactional outbox.
- Stored procedures, functions, triggers, views, and seed/reference data live in their dedicated `database/` subdirectories.
- The backend uses the `mysql2` package with a connection pool and parameterized queries.
- Repositories own SQL statements; services own business rules and transaction boundaries.
- Use `pool.getConnection()`, `beginTransaction()`, `commit()`, and `rollback()` for multi-statement operations. Always release connections in `finally` blocks.
- Use `SELECT ... FOR UPDATE` and unique constraints for reservation/issue concurrency controls.
- Never concatenate untrusted values into SQL. Bind values as parameters; allow-list dynamic identifiers such as sort columns.
- Record applied migration versions in `schema_migrations`. Do not edit a migration after it has been applied to a shared environment; create a new forward migration instead.
- MySQL DDL can implicitly commit. Do not assume a multi-statement DDL migration can always be rolled back as one transaction; use pre-deployment backups and tested forward-repair scripts.

## 5. Entity relationship overview

Principal relationships:
- organizations 1:1 blood_banks or hospitals profile.
- blood_banks 1:N blood_bank_branches.
- organizations 1:N organization_memberships; users 1:N memberships.
- users 0:1 donors.
- donors 1:N donor_appointments and donations.
- donations 1:N collected_units.
- collected_units 1:N lab_samples and 1:N components.
- components 1:N test results and inventory movements.
- blood_requests 1:N blood_request_items.
- request items 1:N stock reservations and issue lines.
- blood_issues 1:N issue_lines and 1:N dispatches.
- organizations and branches own their operational records.

A donation may produce multiple components. Each component must have a unique identity and traceable lifecycle. A request item may be fulfilled by multiple components and may be partially fulfilled.

## 6. Detailed table catalogue

All tables below use InnoDB. Unless stated otherwise, include BIGINT UNSIGNED primary key, created_at DATETIME(3), and updated_at DATETIME(3) where records are mutable. Add public_id CHAR(36) UNIQUE to externally addressable resources.

### 6.1 Identity and access

**users**
- id PK; public_id unique; email VARCHAR(254) nullable; phone_e164 VARCHAR(20) nullable; full_name VARCHAR(160) not null; account_status VARCHAR(24) not null; email_verified_at, phone_verified_at, last_login_at DATETIME(3) nullable; created_at, updated_at.
- At least one login identifier must exist. Normalize email/phone and enforce uniqueness for present values. Password hashes belong in credentials; never store plaintext.

**user_credentials**
- id PK; user_id FK users; credential_type VARCHAR(30); credential_hash VARCHAR(255); created_at; updated_at; revoked_at nullable.
- Supports password or approved external credential types. Use a modern password hashing algorithm.

**refresh_tokens**
- id PK; user_id FK users; token_hash CHAR(64) UNIQUE; expires_at; revoked_at nullable; created_at; user_agent_hash nullable.
- Store only hashes of high-entropy opaque tokens; rotate on use and revoke token families on reuse detection.

**roles**
- id PK; code VARCHAR(60) UNIQUE; name VARCHAR(100); scope_type VARCHAR(20) PLATFORM or ORGANIZATION; description; is_system BOOLEAN; timestamps.

**permissions**
- id PK; code VARCHAR(100) UNIQUE; module VARCHAR(50); description; timestamps.

**role_permissions**
- role_id FK roles; permission_id FK permissions; composite primary key (role_id, permission_id).

**organizations**
- id PK; public_id unique; organization_type VARCHAR(20) BLOOD_BANK or HOSPITAL; legal_name VARCHAR(200); display_name VARCHAR(160); registration_number VARCHAR(100) nullable; status VARCHAR(24); email; phone; structured address fields; timezone VARCHAR(64); timestamps.
- Consider unique (organization_type, registration_number) where registration number is present, subject to jurisdiction.

**organization_memberships**
- id PK; organization_id FK organizations; user_id FK users; membership_status VARCHAR(20); joined_at; ended_at nullable; created_at.
- Enforce one active membership per user/organization using application logic and an appropriate unique-key strategy.

**user_role_assignments**
- id PK; user_id FK users; role_id FK roles; organization_id FK organizations nullable; assigned_by_user_id FK users; created_at; revoked_at nullable. `branch_id` and its foreign key are added in V002 after `blood_bank_branches` is created. The service validates that platform roles have no organization scope and organization roles have a matching organization membership; branch ownership is checked after V002.
- Platform roles have no organization. Organization roles require an organization. Validate branch ownership.

**blood_banks**
- id PK; organization_id FK organizations UNIQUE; license_number VARCHAR(100); license_valid_until DATE nullable; operational_contact_user_id FK users nullable; timestamps.

**blood_bank_branches**
- id PK; organization_id FK organizations; public_id unique; branch_code VARCHAR(40); name VARCHAR(160); structured address; timezone VARCHAR(64); status VARCHAR(20); timestamps.
- Unique (organization_id, branch_code).

**hospitals**
- id PK; organization_id FK organizations UNIQUE; facility_code VARCHAR(60) nullable; facility_type VARCHAR(40) nullable; timestamps.

**hospital_departments**
- id PK; hospital_id FK hospitals; code VARCHAR(40); name VARCHAR(120); status VARCHAR(20); timestamps.
- Unique (hospital_id, code).

### 6.2 Donors and appointments

**donors**
- id PK; public_id CHAR(36) UNIQUE; user_id FK users UNIQUE; date_of_birth DATE nullable; sex_or_gender VARCHAR(30) nullable and collected only if policy requires; blood_group VARCHAR(3) nullable; blood_group_source VARCHAR(20); donor_status VARCHAR(24); preferred_contact_method VARCHAR(20); timestamps.
- Blood group values are constrained to recognized ABO/Rh labels. A self-reported value is never treated as clinically verified. Only an authorized, traceable verification workflow may set source to VERIFIED.
- A user has at most one donor profile. A public account may exist without a donor profile.

**donor_consents**
- id PK; donor_id FK donors; consent_type VARCHAR(50); policy_version VARCHAR(40); consented_at DATETIME(3); withdrawn_at DATETIME(3) nullable; captured_by_user_id FK users nullable; capture_method VARCHAR(20); evidence_reference VARCHAR(255) nullable; created_at.
- Consent is history/event based. Withdrawal updates the relevant grant's withdrawn_at; a later grant creates a new row with its own policy version and timestamp. Enforce current-consent requirements in services before processing the related activity.

**donor_appointment_slots**
- id PK; public_id CHAR(36) UNIQUE; branch_id FK blood_bank_branches; starts_at and ends_at DATETIME(3); capacity SMALLINT UNSIGNED; slot_status VARCHAR(20); created_by_user_id FK users; timestamps.
- Slots are branch-specific and must have positive capacity and end after start. Authorized branch staff create, close, or cancel slots.

**donor_appointments**
- id PK; public_id CHAR(36) UNIQUE; donor_id FK donors; branch_id FK blood_bank_branches; slot_id FK donor_appointment_slots; appointment_start_at and appointment_end_at DATETIME(3); status VARCHAR(24); coordinator_user_id FK users nullable; cancellation_reason VARCHAR(500) nullable; notes TEXT nullable; timestamps.
- A composite FK (slot_id, branch_id) ensures the appointment branch matches the slot branch. A composite unique key (id, donor_id) supports assessment integrity.
- Booking service must lock the slot row in a MySQL transaction, re-check that it is OPEN, count capacity-consuming appointments, and insert only if capacity remains. PENDING, CONFIRMED, CHECKED_IN, COMPLETED, and NO_SHOW consume a slot; CANCELLED and REJECTED do not. Every booking and cancellation path must lock the same slot row and use these same statuses. Do not rely on a pre-booking availability GET to guarantee capacity. Slot creation must reject overlapping active slots for the same branch unless an explicitly approved scheduling policy permits them.
- The appointment times are persisted as a booking snapshot; the service must set them from the selected slot and must not accept arbitrary client-provided times.

**donor_assessments**
- id PK; donor_id FK donors; appointment_id FK donor_appointments nullable; assessed_by_user_id FK users; assessment_at DATETIME(3); outcome VARCHAR(24); protocol_version VARCHAR(40); reason_code VARCHAR(60) nullable; notes TEXT nullable; created_at.
- A composite FK (appointment_id, donor_id) prevents attaching an assessment to another donor's appointment. Reassessment inserts a new record; do not overwrite prior outcomes. Clinical details require restricted access and retention controls.
- Outcome codes are workflow records, not an automated medical determination. Eligibility criteria and deferral protocols require qualified domain-owner approval.

### 6.3 Donation, laboratory, and components

**donations**
- id PK; public_id unique; organization_id FK organizations; branch_id FK blood_bank_branches; donor_id FK donors; appointment_id FK donor_appointments nullable; donation_code VARCHAR(60); collected_at; collection_status VARCHAR(24); collected_by_user_id FK users; notes TEXT nullable; timestamps.
- Unique (organization_id, donation_code).

**collected_units**
- id PK; public_id unique; donation_id FK donations; unit_code VARCHAR(80) UNIQUE; collected_volume_ml DECIMAL(8,2) nullable; anticoagulant_code VARCHAR(40) nullable; status VARCHAR(24); quarantined_at; timestamps.
- One donation may create one or more units only where approved collection processes permit.

**lab_samples**
- id PK; public_id unique; collected_unit_id FK collected_units; sample_code VARCHAR(80) UNIQUE; sampled_at; collected_by_user_id FK users; status VARCHAR(24); timestamps.

**lab_test_catalog**
- id PK; test_code VARCHAR(50) UNIQUE; name VARCHAR(120); description; is_required BOOLEAN; active_from DATE; active_to DATE nullable; status VARCHAR(20).
- Catalog and protocol changes must be versioned and reviewed.

**lab_test_runs**
- id PK; lab_sample_id FK lab_samples; test_catalog_id FK lab_test_catalog; run_reference VARCHAR(80); performed_at; performed_by_user_id FK users; result_code VARCHAR(40); result_summary VARCHAR(500) nullable; instrument_reference VARCHAR(100) nullable; status VARCHAR(24); timestamps.
- Preserve amendments as new versions or explicit amendment records; never silently overwrite results.

**components**
- id PK; public_id unique; collected_unit_id FK collected_units; organization_id FK organizations; branch_id FK blood_bank_branches; component_code VARCHAR(80) UNIQUE; component_type_code VARCHAR(40); blood_group VARCHAR(3) nullable; rh_type VARCHAR(10) nullable; volume_ml DECIMAL(8,2) nullable; processed_at nullable; expires_at nullable; status VARCHAR(24); storage_location_id FK inventory_locations nullable; timestamps.
- A collected unit may produce multiple components. Component catalog, processing, expiry, storage and compatibility rules require domain approval.

**component_test_results**
- id PK; component_id FK components; test_code VARCHAR(50); result_code VARCHAR(40); result_details JSON nullable; performed_at; performed_by_user_id FK users; reviewed_by_user_id FK users nullable; reviewed_at nullable; protocol_version VARCHAR(40); timestamps.

**component_release_decisions**
- id PK; component_id FK components; decision VARCHAR(20) RELEASE, REJECT, QUARANTINE; decision_reason VARCHAR(500) nullable; decided_by_user_id FK users; decided_at; protocol_version VARCHAR(40); timestamps.
- Append-only decision history; only authorized roles can release.

### 6.4 Inventory

**inventory_locations**
- id PK; organization_id FK organizations; branch_id FK blood_bank_branches; location_code VARCHAR(40); name VARCHAR(120); location_type VARCHAR(30); status VARCHAR(20); timestamps.
- Unique (branch_id, location_code).

**inventory_movements**
- id PK; public_id unique; component_id FK components; organization_id FK organizations; from_location_id FK inventory_locations nullable; to_location_id FK inventory_locations nullable; movement_type VARCHAR(30); reference_type VARCHAR(40) nullable; reference_id BIGINT UNSIGNED nullable; performed_by_user_id FK users; occurred_at; reason VARCHAR(500) nullable; created_at.
- Append-only ledger. Correct posted entries with compensating movements, never by editing/deleting history.

**stock_reservations**
- id PK; public_id unique; request_item_id FK blood_request_items; component_id FK components; status VARCHAR(20); reserved_at; expires_at nullable; released_at nullable; created_by_user_id FK users; timestamps.
- Enforce at most one active reservation per component transactionally. Reservation is a hold, not an issue.

**inventory_adjustments**
- id PK; public_id unique; organization_id FK organizations; branch_id FK blood_bank_branches; component_id FK components; adjustment_type VARCHAR(30); reason_code VARCHAR(50); reason TEXT; requested_by_user_id FK users; approved_by_user_id FK users nullable; status VARCHAR(20); created_at; approved_at nullable.
- Separate request and approval where policy requires dual control.

**inventory_transfers**
- id PK; public_id unique; from_organization_id FK organizations; from_branch_id FK blood_bank_branches; to_organization_id FK organizations; to_branch_id FK blood_bank_branches; status VARCHAR(24); requested_by_user_id FK users; approved_by_user_id FK users nullable; dispatched_at nullable; received_at nullable; timestamps.

**inventory_transfer_lines**
- id PK; transfer_id FK inventory_transfers; component_id FK components; line_status VARCHAR(24); received_condition VARCHAR(40) nullable; received_by_user_id FK users nullable; timestamps.
- Cross-organization transfer remains disabled until governance, licensing, custody, and receiving controls are approved.

### 6.5 Requests

**blood_requests**
- id PK; public_id unique; request_number VARCHAR(60) UNIQUE; request_channel VARCHAR(20) PUBLIC or HOSPITAL; requester_user_id FK users; requesting_organization_id FK organizations nullable; fulfilling_organization_id FK organizations nullable; fulfilling_branch_id FK blood_bank_branches nullable; patient_reference VARCHAR(100) nullable; urgency VARCHAR(20); clinical_context VARCHAR(500) nullable and restricted; requested_at; required_by nullable; status VARCHAR(24); submitted_via VARCHAR(20) PORTAL, API, STAFF; external_reference VARCHAR(120) nullable; timestamps.
- Hospital request requires requesting_organization_id of type HOSPITAL. Public request has no requesting organization and is tied to the authenticated requester. Minimize direct patient identifiers.

**blood_request_items**
- id PK; public_id unique; blood_request_id FK blood_requests; component_type_code VARCHAR(40); blood_group VARCHAR(3) nullable; rh_type VARCHAR(10) nullable; requested_units INT UNSIGNED; fulfilled_units INT UNSIGNED default 0; required_by nullable; special_requirements VARCHAR(500) nullable; status VARCHAR(24); timestamps.
- Enforce fulfilled_units <= requested_units. Compatibility and allocation are determined only by approved rules and authorized review.

**request_status_history**
- id PK; blood_request_id FK blood_requests; from_status VARCHAR(24) nullable; to_status VARCHAR(24); changed_by_user_id FK users nullable; changed_by_api_client_id FK api_clients nullable; reason VARCHAR(500) nullable; metadata JSON nullable; created_at.
- Append-only.

**request_reviews**
- id PK; blood_request_id FK blood_requests; review_type VARCHAR(40); decision VARCHAR(24); reviewed_by_user_id FK users; reviewed_at; notes VARCHAR(1000) nullable; policy_version VARCHAR(40) nullable.

### 6.6 Issue and distribution

**blood_issues**
- id PK; public_id unique; issue_number VARCHAR(60) UNIQUE; blood_request_id FK blood_requests; organization_id FK organizations; branch_id FK blood_bank_branches; status VARCHAR(24); authorized_by_user_id FK users; authorized_at; issued_by_user_id FK users nullable; issued_at nullable; timestamps.

**issue_lines**
- id PK; blood_issue_id FK blood_issues; request_item_id FK blood_request_items; component_id FK components; reservation_id FK stock_reservations nullable; status VARCHAR(24); created_at.
- A component may be issued only once. Enforce unique component issue allocation and re-check state inside transaction.

**dispatches**
- id PK; public_id unique; blood_issue_id FK blood_issues; dispatch_number VARCHAR(60) UNIQUE; carrier_reference VARCHAR(120) nullable; dispatched_at nullable; dispatched_by_user_id FK users; status VARCHAR(24); timestamps.

**delivery_confirmations**
- id PK; dispatch_id FK dispatches; received_by_name VARCHAR(160); received_by_user_id FK users nullable; received_at; condition_code VARCHAR(40); notes VARCHAR(1000) nullable; evidence_document_id FK documents nullable; created_at.

### 6.7 Integrations

**api_clients**
- id PK; public_id unique; organization_id FK organizations; client_name VARCHAR(120); client_id VARCHAR(100) UNIQUE; status VARCHAR(20); environment VARCHAR(20) SANDBOX or PRODUCTION; created_by_user_id FK users; timestamps.

**api_client_secrets**
- id PK; api_client_id FK api_clients; secret_hash VARCHAR(255); label VARCHAR(80); created_at; expires_at nullable; revoked_at nullable.
- Store only hashes or managed secret references; show secret once.

**api_client_scopes**
- api_client_id FK api_clients; scope_code VARCHAR(100); composite primary key.

**idempotency_records**
- id PK; api_client_id FK api_clients; idempotency_key VARCHAR(128); request_hash CHAR(64); response_status SMALLINT nullable; response_body JSON nullable; resource_type VARCHAR(60) nullable; resource_public_id CHAR(36) nullable; expires_at; created_at.
- Unique (api_client_id, idempotency_key). Avoid storing sensitive response payloads.

**webhooks**
- id PK; public_id unique; organization_id FK organizations; target_url VARCHAR(2048); signing_secret_hash or managed secret reference; status VARCHAR(20); timestamps.

**webhook_subscriptions**
- webhook_id FK webhooks; event_code VARCHAR(100); composite primary key.

**webhook_deliveries**
- id PK; webhook_id FK webhooks; event_id CHAR(36); payload JSON; status VARCHAR(20); attempt_count INT UNSIGNED; next_attempt_at nullable; last_http_status SMALLINT nullable; created_at; delivered_at nullable.
- Index (status, next_attempt_at). Validate webhook destinations against SSRF risks, including private/loopback/link-local/metadata addresses; revalidate DNS and restrict redirects.

### 6.8 Documents, notifications, audit, and outbox

**documents**
- id PK; public_id unique; organization_id FK organizations nullable; uploaded_by_user_id FK users; storage_key VARCHAR(500); original_filename VARCHAR(255); content_type VARCHAR(120); file_size_bytes BIGINT UNSIGNED; checksum_sha256 CHAR(64); classification VARCHAR(30); malware_scan_status VARCHAR(20); created_at.
- File bytes live in private object storage, not a public web directory. Authorize every download.

**notifications**
- id PK; public_id unique; user_id FK users; channel VARCHAR(20); template_code VARCHAR(80); subject VARCHAR(200) nullable; payload JSON; status VARCHAR(20); scheduled_at nullable; sent_at nullable; created_at.

**notification_deliveries**
- id PK; notification_id FK notifications; provider_reference VARCHAR(160) nullable; attempt_number INT UNSIGNED; status VARCHAR(20); error_code VARCHAR(80) nullable; attempted_at; next_attempt_at nullable.

**audit_logs**
- id PK; public_id unique; actor_user_id FK users nullable; actor_api_client_id FK api_clients nullable; organization_id FK organizations nullable; action_code VARCHAR(100); resource_type VARCHAR(80); resource_public_id CHAR(36) nullable; result VARCHAR(20); ip_address VARBINARY(16) nullable; correlation_id CHAR(36) nullable; metadata JSON nullable; created_at.
- Append-only and access-restricted. Never log passwords, tokens, or unnecessary patient/donor details.

**outbox_events**
- id PK; event_id CHAR(36) UNIQUE; aggregate_type VARCHAR(80); aggregate_public_id CHAR(36); event_type VARCHAR(100); payload JSON; status VARCHAR(20); attempt_count INT UNSIGNED; available_at; processed_at nullable; created_at.
- Index (status, available_at). Insert outbox event in the same transaction as the business change.

## 7. Critical indexes and constraints

| Table | Index / constraint | Purpose |
|---|---|---|
| users | unique normalized email and phone | Login |
| organizations | (organization_type, status) | Organization search |
| organization_memberships | (organization_id, user_id, membership_status) | Tenant membership |
| blood_bank_branches | unique (organization_id, branch_code) | Branch identity |
| donor_appointments | (blood_bank_branch_id, appointment_start_at, status) | Branch calendar |
| donor_appointments | (donor_id, appointment_start_at) | Donor history |
| donations | unique (organization_id, donation_code) | Traceability |
| collected_units | unique unit_code | Unit identity |
| lab_samples | unique sample_code | Sample identity |
| components | unique component_code; (organization_id, branch_id, status, expires_at) | Stock selection |
| inventory_movements | (component_id, occurred_at) | Movement history |
| stock_reservations | (component_id, status); (request_item_id, status) | Reservation lookup |
| blood_requests | (requesting_organization_id, status, requested_at) | Hospital queue |
| blood_requests | (fulfilling_organization_id, fulfilling_branch_id, status) | Blood bank queue |
| request_status_history | (blood_request_id, created_at) | Request timeline |
| issue_lines | unique component_id | Prevent duplicate issue |
| webhook_deliveries | (status, next_attempt_at) | Retry worker |
| outbox_events | (status, available_at) | Outbox worker |
| audit_logs | (organization_id, created_at); (resource_type, resource_public_id) | Audit lookup |

MySQL unique indexes permit multiple NULL values. Normalize empty optional identifiers to NULL and document intended uniqueness semantics. Confirm indexes with EXPLAIN against representative queries.

## 8. Status lifecycles

These are proposed state labels; domain owners must approve exact transitions.

- Appointment: REQUESTED → CONFIRMED → CHECKED_IN → COMPLETED; exceptions: CANCELLED, NO_SHOW, RESCHEDULED.
- Donor assessment: PENDING → ELIGIBLE, DEFERRED, or INELIGIBLE. Reassessment creates a new record.
- Collection/unit: COLLECTED → QUARANTINED → PROCESSING; outcomes include RELEASED, REJECTED, DISCARDED, RECALLED, EXPIRED.
- Component: QUARANTINED → PROCESSING → AVAILABLE → RESERVED → ISSUED. Other controlled states: REJECTED, DISCARDED, RECALLED, EXPIRED, TRANSFER_PENDING, IN_TRANSIT.
- Request: DRAFT → SUBMITTED → UNDER_REVIEW → APPROVED → PARTIALLY_FULFILLED → FULFILLED. Other paths: REJECTED, ON_HOLD, CANCEL_REQUESTED, CANCELLED, EXPIRED.
- Reservation: ACTIVE → CONSUMED, RELEASED, or EXPIRED.
- Issue/dispatch: PREPARED → AUTHORIZED → ISSUED → DISPATCHED → DELIVERED, with controlled cancellation/return where permitted.

Clients cannot set arbitrary statuses. Services validate transitions and append history. A component cannot be reserved unless it is released, eligible, not expired/recalled/quarantined, and not already held or issued.

## 9. Transaction and concurrency design

MySQL transaction and row-locking controls are mandatory. Redis locks alone are insufficient.

### 9.1 Reserve components
Within one short raw SQL interactive transaction:
1. Lock the request item and candidate component rows using parameterized SELECT ... FOR UPDATE.
2. Verify request state and outstanding quantity.
3. Re-check component ownership, branch, release status, expiry, recall/quarantine state, and approved allocation criteria.
4. Verify there is no active reservation or completed issue.
5. Insert reservation and update component allocation state.
6. Append inventory movement/allocation event and audit record.
7. Insert outbox event.
8. Commit; rollback all writes on failure.

Use a unique active-reservation strategy and bounded retries for recognized deadlocks. An availability GET is informational and never guarantees stock.

### 9.2 Issue reserved components
Within one transaction:
1. Lock reservation, component, request item, and issue records in a consistent order.
2. Verify reservation is active and unexpired.
3. Re-check release, expiry, recall, location, and allocation.
4. Verify required approvals and separation-of-duty rules.
5. Create issue and issue-line records.
6. Mark reservation consumed and component issued.
7. Append inventory movement and request status history.
8. Update fulfilled quantity with a guarded update.
9. Write audit and outbox events.
10. Commit.

Unique constraints are safety nets, not replacements for transactional validation.

### 9.3 Adjustments, transfers, and deadlocks
- Separate adjustment request and approval where policy requires.
- Correct posted movements with compensating movements.
- Record transfer source, destination, component, custody, dispatch, and receipt.
- Cross-organization transfer is disabled until governance is approved.
- Keep transactions short and never call external services inside them.
- Use a consistent lock order and bounded retry for transient deadlocks; all retried commands must be idempotent.

## 10. REST API design

Base path: /api/v1. JSON over HTTPS. Public UUIDs appear in URLs.

### 10.1 Conventions
- ISO-8601 timestamps with timezone offsets.
- Pagination initially uses page and pageSize; allow-list filter and sort fields.
- HTTP status: 400 invalid input, 401 unauthenticated, 403 unauthorized, 404 missing/inaccessible resource, 409 state/idempotency conflict, 422 business-rule validation, 429 rate limited, 500 generic server error.
- Include requestId/correlation ID.
- Never expose SQL, stack traces, secrets, or unnecessary clinical data.
- Use Idempotency-Key for retryable create/command operations.
- Publish OpenAPI schemas, scopes, examples, and error codes.

### 10.2 Response format

Success:
{
  "data": {},
  "meta": { "requestId": "correlation-uuid" }
}

Paginated:
{
  "data": [],
  "meta": { "page": 1, "pageSize": 25, "total": 0, "requestId": "correlation-uuid" }
}

Error:
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request is invalid.",
    "details": [],
    "requestId": "correlation-uuid"
  }
}

### 10.3 Initial endpoint catalogue

| Method | Path | Access / purpose |
|---|---|---|
| POST | /api/v1/auth/register | Public account registration |
| POST | /api/v1/auth/login | User authentication |
| POST | /api/v1/auth/refresh | Rotate refresh token |
| POST | /api/v1/auth/logout | Revoke session |
| GET | /api/v1/me | Current account |
| POST | /api/v1/donors | Create own donor profile |
| GET/PATCH | /api/v1/donors/me | Read/update own allowed profile |
| GET | /api/v1/blood-banks | Public verified blood bank directory |
| GET | /api/v1/blood-banks/:id/branches | Public branch directory |
| GET | /api/v1/branches/:id/appointment-slots | Available appointment slots |
| POST | /api/v1/appointments | Book own appointment |
| GET | /api/v1/appointments/me | Own appointments |
| POST | /api/v1/public/blood-requests | Submit public request |
| GET | /api/v1/public/blood-requests/:id | Track own request |
| GET/POST | /api/v1/bb/donations | Blood bank donation queue / collection |
| POST | /api/v1/bb/donations/:id/assessments | Authorized donor assessment |
| POST | /api/v1/bb/components/:id/test-results | Record permitted test result |
| POST | /api/v1/bb/components/:id/release-decision | Authorized release decision |
| GET | /api/v1/bb/inventory | Authorized inventory search |
| POST | /api/v1/bb/requests/:id/reviews | Review/approve/reject request |
| POST | /api/v1/bb/request-items/:id/reservations | Reserve eligible components |
| POST | /api/v1/bb/issues | Create/authorize issue |
| POST | /api/v1/bb/dispatches | Record dispatch |
| POST | /api/v1/hospital/requests | Hospital request |
| GET | /api/v1/hospital/requests | Hospital's own requests |
| GET | /api/v1/hospital/requests/:id | Hospital's own request details |
| POST | /api/v1/hospital/requests/:id/cancel | Request cancellation |
| POST | /api/v1/integrations/oauth/token | ERP client authentication |
| POST | /api/v1/integrations/hospital/requests | ERP/HIS request submission |
| GET | /api/v1/integrations/hospital/requests/:id | ERP/HIS request tracking |
| GET | /api/v1/integrations/inventory/availability | Scoped informational availability |

Exact request fields, scopes, status codes, and clinical workflow requirements are defined in the OpenAPI specification and require stakeholder approval. Availability does not reserve stock.

### 10.4 Authentication
- Human users authenticate through the portal. Use short-lived access tokens and securely rotated refresh tokens.
- Prefer secure, HttpOnly, SameSite cookies for browser sessions where appropriate; do not store long-lived credentials in local storage.
- ERP clients use OAuth 2.0 client credentials or approved equivalent, tied to one organization and explicit scopes.
- Show API secrets once; store only hashes or managed secret references. Support rotation and revocation.

## 11. Raw SQL and JavaScript database implementation

The database schema and database objects are managed only through version-controlled MySQL SQL scripts. The backend accesses MySQL through the `mysql2` driver; no ORM or ORM-managed migration framework is used.

- Keep the database bootstrap at `database/00_create_database.sql`.
- Store ordered schema migrations in `database/migrations/`.
- Store procedures, functions, triggers, views, and seed data in their dedicated `database/` subdirectories.
- Use a `mysql2` connection pool configured from environment variables.
- Repositories contain parameterized SQL statements; services enforce business rules and own transaction boundaries.
- For multi-statement DML operations, acquire a connection, begin a transaction, execute statements, commit on success, roll back on failure, and always release the connection.
- Use `SELECT ... FOR UPDATE`, unique constraints, and transactional checks for stock reservation and issue.
- Bind all values as parameters. Allow-list dynamic identifiers such as sort columns; never concatenate untrusted input into SQL.
- Track applied migration versions and checksums in `schema_migrations`. Applied migration files are immutable.
- MySQL DDL may implicitly commit. Design and test DDL migrations accordingly and use backups/forward-repair scripts where required.

## 12. Background jobs and event delivery

Use a durable MySQL outbox. Write the outbox event in the same transaction as the business change. A worker claims pending events in bounded batches, publishes notifications/webhooks, and records attempts. Redis-backed queues may assist execution but are not the durable source.

Initial event codes:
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

Events contain an event ID, schema version, occurred-at timestamp, resource public ID, and minimum required data. Webhooks are at-least-once; consumers deduplicate by event ID.

## 13. Security and privacy controls

- Deny by default; enforce organization and branch scoping in services/repositories.
- Resolve resources within caller scope to prevent insecure direct object references.
- Use Argon2id or another approved modern password hashing algorithm.
- Hash refresh tokens and API secrets; rotate/revoke them.
- Apply CSRF protection when cookie authentication is used.
- Validate upload size, type, file signature, and malware scan result.
- Store documents privately and issue short-lived authorized download URLs.
- Redact personal/clinical information from logs.
- Audit privileged reads and high-risk state changes.
- Define consent, retention, correction, and deletion procedures with legal/compliance owners.
- Use TLS, encrypted storage/backups, and external secret management.

## 14. Testing and acceptance criteria

Unit tests:
- Status transitions and permission evaluation.
- Tenant/branch scoping.
- Appointment capacity rules.
- Component availability predicate.
- Reservation expiry/release.
- Idempotency behavior.

Integration tests against MySQL:
- Migrations, foreign keys, unique constraints, and indexes.
- Two concurrent reservation attempts for the same component: at most one succeeds.
- Expired, recalled, quarantined, or issued components cannot be reserved.
- A component cannot be issued twice.
- Hospital users cannot read another hospital's requests.
- Blood bank users cannot access another bank's stock.
- Public users can only access their own donor profile, appointments, and requests.
- API scopes and organization isolation.
- Outbox and webhook retry/deduplication.

End-to-end tests:
- Public registration → donor profile → appointment.
- Appointment → assessment → collection.
- Collection → quarantine → testing → authorized release.
- Component → reservation → issue → dispatch → receipt.
- Hospital portal request and ERP API request.
- Rejection, cancellation, partial fulfilment, expiry, and recall.

Release acceptance:
1. Migrations apply to a new database and supported upgrade path.
2. No TypeScript source or build configuration exists.
3. Tenant/branch isolation tests pass.
4. Concurrent tests prove components cannot be reserved or issued twice.
5. High-risk transitions have actor attribution and audit history.
6. Clinical workflows have domain-owner sign-off.
7. OpenAPI contracts are published and tested.
8. Backup restore and monitoring are verified.

## 15. Implementation sequence

1. Resolve operating model, clinical, privacy, and approval decisions.
2. Review and apply V001-V009 in numeric order in a development database; verify every table, foreign key, index, and migration-ledger row before implementing dependent services.
3. Implement authentication, memberships, roles, and permission middleware.
4. Implement donor profiles, consent, appointment slots, and booking.
5. Implement collection, unit identifiers, samples, and laboratory records.
6. Implement component processing, release decisions, and traceability.
7. Implement inventory ledger, reservation, adjustment, and transfer controls.
8. Implement public/hospital requests, reviews, and status history.
9. Implement issue, dispatch, and receipt.
10. Implement API clients, idempotency, webhooks, outbox, and notifications.
11. Implement reports, audit views, security hardening, and production operations.

## 16. Open decisions before production

- Independent blood bank governance and inter-bank transfer rules.
- Whether hospitals select a supplying bank or platform/staff assign one.
- Approved component catalogue, blood group/typing representation, testing protocols, compatibility rules, and expiry policies.
- Clinical approval and separation-of-duty requirements for assessment, test review, release, reservation, and issue.
- Required patient/requester information and legal basis for collection/retention.
- Appointment capacity, walk-in donation, and rescheduling rules.
- Reservation expiry, allocation priority, partial fulfilment, cancellation, and recall procedures.
- Whether public requests require hospital/doctor documentation or other verification.
- API onboarding, scopes, SLAs, webhook events, and integration support.
- Hosting region, data residency, availability, recovery point objective, and recovery time objective.

## 17. Conclusion

This LLD provides the implementation blueprint for BBMS using JavaScript, Next.js, Express.js, and MySQL with raw SQL scripts. It separates public, hospital, and blood bank responsibilities; models donation and component traceability; and makes stock reservation and issue transactional and auditable.

Clinical rules and unresolved operating policies remain subject to expert approval. The V001-V009 MySQL migration set is now committed under `database/migrations/`. The next step is to execute and validate it against a clean development MySQL database, resolve any server-specific errors with forward-only repair scripts, and then implement the JavaScript services against the verified schema.
