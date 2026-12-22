# Blood Bank Management System — Role and Permission Matrix

Related: [HLD](./HIGH_LEVEL_DESIGN.md) · [LLD](./LOW_LEVEL_DESIGN.md)

Status: Proposed baseline. Organization owners, clinical governance, privacy, and compliance teams must approve it before production.

## 1. Authorization principles

1. Deny by default; grant only explicit permissions.
2. Combine RBAC with organization, branch, department, and resource-ownership checks.
3. Public users have no administrative role and may access only their own permitted resources.
4. Hospital users are limited to their hospital; blood bank users to their blood bank and assigned branches.
5. Platform Super Admin privileges do not imply clinical authority.
6. High-risk actions may require independent approval. The performer cannot approve their own action where policy mandates separation of duties.
7. Enforce permissions in backend services for every request. UI visibility is not an authorization control.
8. Audit privileged reads and high-risk state changes.

## 2. Role catalogue

| Role code | Scope | Responsibility |
|---|---|---|
| PLATFORM_SUPER_ADMIN | Platform | Platform configuration and organization onboarding |
| BLOOD_BANK_ADMIN | Blood bank organization | Organization, branches, memberships and oversight |
| BLOOD_BANK_STAFF | Assigned blood bank/branch | Permitted operational tasks |
| DONOR_COORDINATOR | Assigned branch | Donor coordination and appointments |
| MEDICAL_OFFICER | Approved blood bank scope | Authorized clinical assessment and decisions |
| LAB_TECHNICIAN | Assigned laboratory/branch | Authorized laboratory work and result entry |
| INVENTORY_MANAGER | Assigned branch | Locations, reservations, movements and adjustments |
| DISPATCH_STAFF | Assigned branch | Dispatch preparation and handover |
| COMPLIANCE_AUDITOR | Approved organization scope | Read-only compliance and audit review |
| HOSPITAL_ADMIN | Hospital organization | Hospital users, departments and API clients |
| HOSPITAL_COORDINATOR | Hospital/department | Request coordination |
| DOCTOR | Hospital/department | Clinical request information as authorized |
| HOSPITAL_STAFF | Hospital/department | Request tracking and operational tasks |
| HOSPITAL_INVENTORY_STAFF | Hospital/department | Receipt and hospital-side inventory |
| PUBLIC_USER | Own account/resources | Donor profile, appointments, public requests and tracking |

## 3. Permission catalogue

Migrations V001 and V010 seed the built-in role catalogue and permission codes into MySQL. They deliberately do not create any role-to-permission grants in `role_permissions`. Grant assignments must be reviewed and approved before they are seeded or enabled in the application. The API enforces platform-only organization creation/approval, active organization membership, organization and branch scope, and deny-by-default role grants.

| Permission code | Description |
|---|---|
| platform.organizations.manage | Create, suspend and configure organizations |
| organization.read | Read own organization profile |
| organization.approve | Approve or suspend an organization (platform-only) |
| organization.members.read | Read memberships in own organization |
| organization.roles.read | Read role catalogue and assignments |
| hospital.department.manage | Manage departments in own hospital |
| platform.configuration.manage | Manage platform configuration |
| organization.profile.manage | Update own organization profile |
| organization.members.manage | Manage own organization memberships |
| organization.roles.assign | Assign approved roles within own organization |
| branch.manage | Manage own blood bank branches |
| donor.profile.create_own | Create own donor profile |
| donor.profile.read_own | Read own donor profile |
| donor.profile.update_own | Update permitted own fields |
| donor.profile.read_scoped | Read donor data for authorized operational purpose |
| donor.consent.manage_own | Record or withdraw own consent |
| donor.appointment.create_own | Book own appointment |
| donor.appointment.read_own | Read own appointments |
| donor.appointment.manage_scoped | Coordinate appointments in assigned scope |
| donor.assessment.record | Record donor assessment |
| donor.assessment.approve | Approve assessment where policy requires |
| donation.collection.record | Record collection |
| laboratory.sample.manage | Manage sample workflow |
| laboratory.catalog.manage | Create, edit and submit organization-scoped laboratory catalogue drafts |
| laboratory.catalog.approve | Independently approve or retire real laboratory catalogue entries |
| laboratory.result.record | Record permitted test results |
| laboratory.result.review | Review or amend results through controlled workflow |
| component.process | Record component processing |
| component.release.authorize | Authorize component release |
| component.quarantine | Quarantine component |
| component.recall | Initiate or authorize recall |
| inventory.read_scoped | Read scoped inventory |
| inventory.location.manage | Manage inventory locations |
| inventory.reserve | Reserve eligible components |
| inventory.adjust.request | Request inventory adjustment |
| inventory.adjust.approve | Approve inventory adjustment |
| inventory.transfer.request | Request stock transfer |
| inventory.transfer.approve | Approve stock transfer |
| inventory.transfer.receive | Confirm transfer receipt |
| request.public.submit_own | Submit own public request |
| request.public.read_own | Track own public request |
| request.hospital.submit | Submit request for own hospital |
| request.hospital.read_scoped | Read own hospital requests |
| request.review | Review requests assigned to blood bank |
| request.approve | Approve request under policy |
| request.reject | Reject request with reason |
| issue.prepare | Prepare issue |
| issue.authorize | Authorize issue under policy |
| issue.record | Record component issue |
| dispatch.create | Create dispatch |
| dispatch.record | Record dispatch handover |
| delivery.confirm | Confirm receipt in authorized role |
| integration.client.manage | Manage own organization's API clients |
| integration.secret.rotate | Rotate or revoke API credentials |
| audit.read_scoped | Read audit events in assigned scope |
| report.read_scoped | Read approved scoped reports |

## 4. Role-to-capability matrix

Legend: ✓ = baseline grant; D = conditional/delegated grant requiring explicit assignment; R = read-only; — = no baseline grant. Every grant remains subject to tenant, branch, department, ownership, and workflow-state checks.

| Capability | Platform Admin | BB Admin | BB Staff | Coordinator | Medical Officer | Lab Tech | Inventory | Dispatch | Auditor | Hospital Admin | Hospital Coord. | Doctor | Hospital Staff | Hospital Inventory | Public |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Platform organization/config | ✓ | — | — | — | — | — | — | — | R | — | — | — | — | — | — |
| Own organization/members | D | ✓ | — | — | — | — | — | — | R | ✓ | — | — | — | — | — |
| Branch configuration | D | ✓ | — | — | — | — | — | — | R | — | — | — | — | — | — |
| Own donor profile/consent | — | — | — | — | — | — | — | — | — | — | — | — | — | — | ✓ |
| Scoped donor read | — | D | D | ✓ | ✓ | D | — | — | R | — | — | — | — | — | — |
| Appointment coordination | — | D | D | ✓ | D | — | — | — | R | — | — | — | — | — | Own |
| Donor assessment | — | D | — | — | ✓ | — | — | — | R | — | — | — | — | — | — |
| Collection record | — | D | ✓ | D | D | — | — | — | R | — | — | — | — | — | — |
| Sample/test operations | — | D | — | — | D | ✓ | — | — | R | — | — | — | — | — | — |
| Catalogue draft management | — | D | — | — | D | — | — | — | R | — | — | — | — | — | — |
| Catalogue approval | — | — | — | — | D* | — | — | — | R | — | — | — | — | — | — |
| Test review | — | D | — | — | D | D | — | — | R | — | — | — | — | — | — |
| Component release | — | — | — | — | D* | — | — | — | R | — | — | — | — | — | — |
| Inventory/location | — | D | D | — | D | — | ✓ | D | R | — | — | — | — | — | — |
| Reservation | — | D | D | — | D | — | ✓ | — | R | — | — | — | — | — | — |
| Adjustment request/approval | — | D | D | — | — | — | ✓/D | — | R | — | — | — | — | — | — |
| Public request review | — | D | D | ✓ | D | — | D | — | R | — | — | — | — | — | Own |
| Hospital request submission | — | — | — | — | — | — | — | — | — | ✓ | ✓ | D | D | — | — |
| Hospital request tracking | — | — | — | — | — | — | — | — | — | ✓ | ✓ | ✓ | ✓ | D | — |
| Issue preparation/authorization | — | D | — | — | D | — | ✓ | D | R | — | — | — | — | — | — |
| Dispatch | — | D | — | — | D | — | D | ✓ | R | — | — | — | — | — | — |
| Delivery confirmation | — | — | — | — | — | — | — | D | R | ✓ | D | D | D | ✓ | — |
| API client management | — | D | — | — | — | — | — | — | R | ✓ | — | — | — | — | — |
| Scoped audit/report read | D | D | — | — | — | — | — | — | ✓ | D | — | — | — | — | — |

*Component release must be granted only to personnel formally authorized under the blood bank's approved clinical governance. A role label alone does not establish clinical authority.

*Catalogue authors cannot approve their own entries. Medical Officers may independently review laboratory results. The Blood Bank Super User is additionally granted `laboratory.result.review` by migration V018 and may review on behalf; these decisions are explicitly labelled `SUPER USER APPROVED`. Neither role may review a result they personally performed. Clinical governance must formally authorize this delegated review responsibility before production use.

## 5. Separation-of-duty controls

| Action | Performer | Independent control |
|---|---|---|
| Donor assessment | Authorized assessor | Clinical approval if policy requires |
| Laboratory test entry | Lab technician | Medical Officer or authorized Blood Bank Super User review; reviewer must be a different user |
| Component release | Authorized clinical role | Approved release checklist and separate approval if mandated |
| Inventory adjustment | Inventory manager/requester | Different approver for controlled adjustments |
| Blood issue | Authorized issue operator | Separate issue authorization where required |
| Inter-branch transfer | Sending branch staff | Sending approval and receiving confirmation |
| API credential creation | Organization admin | Audit, limited scopes and secret rotation |

Enforce distinct actor identities in the same database transaction when dual control applies. Do not rely on the UI to prevent self-approval.

## 6. Backend authorization algorithm

1. Authenticate the user or API client.
2. Resolve active organization and optional branch context.
3. Load active membership and role assignments.
4. Resolve required permission codes.
5. Verify resource organization and branch match the caller's scope.
6. Verify ownership for own-resource operations.
7. Validate resource state and requested transition.
8. Enforce separation-of-duty rules for high-risk actions.
9. Write required audit event.

A permission never overrides tenant boundaries. Any approved platform break-glass access must be time-bound, reason-coded, and audited.

## 7. Approval checklist

- [ ] Approve role definitions with each participating organization.
- [ ] Approve clinical authority and component release roles.
- [ ] Approve dual-control and separation-of-duty rules.
- [ ] Approve department and branch scoping.
- [ ] Approve public identity verification and request visibility.
- [ ] Define sensitive-field masking by role.
- [ ] Test cross-tenant access denial for every resource family.
- [ ] Test revoked memberships, roles, and disabled organizations.
- [ ] Audit privileged reads and high-risk writes.
- [ ] Review role assignments periodically.

## 8. Related documents

- [High-Level Design](./HIGH_LEVEL_DESIGN.md)
- [Low-Level Design](./LOW_LEVEL_DESIGN.md)
- [Database ER Diagram](./DATABASE_ER_DIAGRAM.md)
- [API Specification](./API_SPECIFICATION.md)
