# BloodLink — End-to-End Screen-by-Screen Workflow Guide

| Document property | Value |
|---|---|
| Product | BloodLink — Blood Bank Management System |
| Scope | Donor entry through collection, laboratory, component processing, inventory, request fulfilment and dispatch |
| Audience | Demo operators, blood-bank operations teams, QA testers, implementation teams and reviewers |
| UI implementation | JavaScript / Next.js |
| Backend / data | Express.js APIs and MySQL |
| Status | Screen guide aligned to the current repository implementation; verify labels against the running build after UI changes |

## 1. Purpose and how to use this guide

This guide documents the user-visible journey from donor registration to the final dispatch and delivery confirmation. It describes the screens, navigation, intended operator, typical interaction, expected evidence and workflow boundaries.

The Blood Bank workspace currently presents these primary navigation areas:

1. Appointments
2. Blood requests
3. Inventory
4. Laboratory
5. Components
6. Issues & dispatch

The donor and recipient experiences are separate entry points. Hospital users have a separate Hospital workspace. A single configured **Demo Blood Bank Super User** can demonstrate the blood-bank workflow in demo mode without repeatedly signing in and out. The UI displays a demo-mode notice when that mode is active.

> **Clinical safety boundary:** Demo records and same-user demo approvals must be labelled **DEMO — NOT CLINICAL**. They are not real donor eligibility decisions, laboratory authorizations, compatibility determinations, component release approvals, transfusion instructions or permission to issue blood for patient use. Production workflows must enforce the configured qualified-personnel and independent-authorization requirements.

## 2. End-to-end journey at a glance

```mermaid
flowchart TD
  A[Public home / donor entry] --> B[Register or sign in]
  B --> C[Donor profile]
  C --> D[Book appointment]
  D --> E[Blood Bank: Appointments]
  E --> F[Check in donor]
  F --> G[Assessment]
  G --> H[Record collection]
  H --> I[Laboratory: register sample]
  I --> J[Enter test results]
  J --> K[Independent review]
  K --> L[Components: process unit]
  L --> M[Component test and review]
  M --> N[Verify blood-group provenance]
  N --> O[Release decision]
  O --> P[Inventory and storage movement]
  P --> Q[Blood request queue]
  Q --> R[Operational review]
  R --> S[Item-level allocation review]
  S --> T[Reserve component]
  T --> U[Issues & dispatch: prepare issue]
  U --> V[Authorize and issue]
  V --> W[Create dispatch]
  W --> X[Dispatch status updates]
  X --> Y[Delivery confirmation]
```

The workflow is not a single automatic status change. Each stage records a separate action and must satisfy its own validation and authorization rules. The actual available actions depend on the selected organization, branch, permissions, record status and configured catalogue.

## 3. Access and workspace entry screens

### Screen 01 — BloodLink home / public entry

- **Entry:** `/`
- **Purpose:** Starting point for a donor, recipient or staff user.
- **Typical user:** Public visitor.
- **What to do:** Choose the donor/personal journey, blood-request centre, or sign-in route appropriate to the task.
- **Expected result:** The visitor reaches the relevant public page or authenticated workspace.
- **Evidence to capture:** Home page showing the available entry choices.
- **Checks:** Do not expose organization-only queues or operational controls to an unauthenticated visitor.

**Screenshot:** `[SCREENSHOT 01 — BloodLink home]`

### Screen 02 — Sign in / session restoration

- **Entry:** `/login` (workspace links can redirect here with a return destination).
- **Purpose:** Authenticate once and restore the user's permitted workspace.
- **Typical user:** Donor, hospital member or blood-bank member.
- **What to do:** Sign in using the configured account. Continue to the destination requested by the application.
- **Expected result:** The server validates the account and the workspace checks membership, organization, branch and permissions.
- **Evidence to capture:** Sign-in screen and successful landing page; redact credentials and tokens.
- **Checks:** An authenticated account without the required membership must not gain access by changing the URL.

**Screenshot:** `[SCREENSHOT 02 — Sign-in]`

### Screen 03 — Donor registration

- **Entry:** Public registration route linked from the home page.
- **Purpose:** Create the account needed for donor self-service.
- **Typical user:** Prospective donor.
- **What to do:** Complete the registration fields presented by the live form and submit. Follow the configured account-verification process if enabled.
- **Expected result:** Account creation follows the current verification and activation policy. A pending or unverified account must not be treated as an approved donor.
- **Evidence to capture:** Empty registration form and successful/pending confirmation state.
- **Checks:** Use test identities in demos. Do not place unnecessary patient or sensitive health information in free-text fields.

**Screenshot:** `[SCREENSHOT 03 — Donor registration]`

### Screen 04 — Donor profile and personal dashboard

- **Entry:** Donor/personal workspace, including `/donor` and the donor dashboard.
- **Purpose:** Let a donor review their profile, appointments and donation history.
- **Typical user:** Signed-in donor.
- **What to do:** Review profile details, update only fields the donor is permitted to change, view upcoming appointments and donation history.
- **Expected result:** The donor sees their own records only. Verified or protected fields are not freely editable by the donor.
- **Evidence to capture:** Donor dashboard with appointment and history sections.
- **Checks:** Confirm that one donor cannot view another donor's profile or records.

**Screenshot:** `[SCREENSHOT 04 — Donor dashboard]`

### Screen 05 — Blood request centre (public recipient)

- **Entry:** `/requests`
- **Purpose:** Submit and track a personal/public blood request.
- **Typical user:** Public requester; authorized hospital users can select the hospital channel.
- **Fields shown in the current UI:** Request channel, optional hospital organization (for hospital channel), preferred blood-bank branch, urgency, component, optional blood group, units, patient reference and non-diagnostic context.
- **What to do:** Select the correct request channel, enter the request details and submit. Record the generated request number.
- **Expected result:** A request is created and appears in the request-tracking list. Submission does not guarantee stock or fulfilment.
- **Evidence to capture:** New request form and submitted request row.
- **Checks:** Blood group is optional in the form and must never be inferred by the application. Clinical suitability and compatibility remain professional decisions.

**Screenshot:** `[SCREENSHOT 05 — Blood request centre]`

## 4. Blood-bank operational screens

### Screen 06 — Blood Bank workspace and branch context

- **Entry:** `/blood_bank`
- **Purpose:** Central operational workspace for a blood-bank organization.
- **Typical user:** Blood-bank member; demo operator when Demo Super User Mode is enabled.
- **What to do:** Select the authorized blood-bank organization and branch. Confirm the workspace heading and active branch before performing work.
- **Visible areas:** Appointments, Blood requests, Inventory, Laboratory, Components, Issues & dispatch.
- **Expected result:** The page loads records for the selected organization and branch only.
- **Evidence to capture:** Workspace sidebar, selected organization/branch and demo-mode banner if applicable.
- **Checks:** Server-side permissions remain authoritative. The UI's selected organization/branch is context, not proof of authorization.

**Screenshot:** `[SCREENSHOT 06 — Blood Bank workspace]`

### Screen 07 — Appointments queue and slot creation

- **Navigation:** Blood Bank workspace → **Appointments**.
- **Purpose:** Manage branch appointment availability and the donor appointment queue.
- **Typical user:** Appointment coordinator or permitted blood-bank operator.
- **What to do:**
  1. Confirm the selected branch.
  2. Use the appointment-slot creator to define an available slot using the fields required by the form.
  3. Refresh the queue and locate the donor appointment.
  4. Review donor name, appointment date/time and current status.
- **Expected result:** The slot is available for booking and the queue shows the booked appointment.
- **Evidence to capture:** Slot-creation form, available slots and appointment queue.
- **Checks:** Appointment time must be consistent with the slot and branch rules. A failed or conflicting booking should be corrected rather than bypassed.

**Screenshot:** `[SCREENSHOT 07 — Appointment queue and slot creator]`

### Screen 08 — Appointment actions and donor check-in

- **Navigation:** Appointments → select the relevant donor row → available action.
- **Purpose:** Record the donor's arrival and progress the appointment through the permitted check-in state.
- **Typical user:** Donor coordinator / authorized branch operator.
- **What to do:** Find the appointment using the donor and appointment time, verify the correct person using the organization's approved procedure, then use the displayed check-in action.
- **Expected result:** Appointment status changes to the next valid state and the action is traceable.
- **Evidence to capture:** Before and after appointment status, with personal details masked for external sharing.
- **Checks:** Do not mark a donor as checked in merely to advance a demo. Use a clearly identified test donor and demo records.

**Screenshot:** `[SCREENSHOT 08 — Donor check-in]`

### Screen 09 — Donor assessment

- **Navigation:** Appointments → donor workflow action / assessment form.
- **Purpose:** Capture the assessment record required before collection.
- **Typical user:** Staff member assigned by the approved blood-bank procedure; qualified reviewer where required.
- **What to do:** Open the correct donor/appointment context, complete the configured assessment fields and record the assessment using the permitted action.
- **Expected result:** The assessment is stored with its protocol/version and status. The workflow only proceeds when the required decision is recorded.
- **Evidence to capture:** Assessment form, protocol/version indicator if shown, and saved status.
- **Checks:** This application records the decision; it does not determine donor eligibility. Do not invent or substitute clinical thresholds or eligibility criteria.

**Screenshot:** `[SCREENSHOT 09 — Donor assessment]`

### Screen 10 — Blood collection

- **Navigation:** Appointment/donor workflow → collection action.
- **Purpose:** Record the collection event and collected unit(s).
- **Typical user:** Authorized collection staff.
- **What to do:** Select the correct donor/appointment, enter the collection details requested by the form, identify the collection unit/bag and submit.
- **Expected result:** A donation/collection record is created. Collected units begin in quarantine and are not immediately available inventory.
- **Evidence to capture:** Collection form and saved collection/unit reference.
- **Checks:** Ensure the record is associated with the correct donor and appointment. Never treat collection as equivalent to component release.

**Screenshot:** `[SCREENSHOT 10 — Collection record]`

## 5. Laboratory and component screens

### Screen 11 — Laboratory sample queue

- **Navigation:** Blood Bank workspace → **Laboratory**.
- **Purpose:** Register and track samples associated with collected units.
- **Typical user:** Laboratory technician or authorized laboratory operator.
- **What to do:** Open the laboratory area, locate eligible collected units, create/register the sample and verify that the sample is linked to the correct source unit.
- **Expected result:** The sample appears in the laboratory queue with a traceable reference and current status.
- **Evidence to capture:** Eligible-unit list, sample-registration form and resulting sample row.
- **Checks:** Sample identity and source-unit linkage must be checked. Do not use an unrelated sample to progress the workflow.

**Screenshot:** `[SCREENSHOT 11 — Laboratory sample registration]`

### Screen 12 — Laboratory test catalogue

- **Navigation:** Laboratory → catalogue / catalogue draft controls.
- **Purpose:** Manage the configured test catalogue used by laboratory workflows.
- **Typical user:** Authorized catalogue administrator / laboratory lead.
- **What to do:** Review the existing catalogue. Where the application exposes draft creation, create a draft using approved test definitions and submit the available review/activation action.
- **Expected result:** Catalogue changes follow the draft and review lifecycle. A catalogue entry is not automatically a clinically approved test merely because it exists.
- **Evidence to capture:** Catalogue list, draft details and resulting status.
- **Checks:** Do not invent test names, reference ranges, thresholds or clinical values. These must be supplied and approved by qualified professionals.

**Screenshot:** `[SCREENSHOT 12 — Laboratory test catalogue]`

### Screen 13 — Laboratory test execution

- **Navigation:** Laboratory → open sample → test-run / result entry.
- **Purpose:** Record the laboratory work performed against a registered sample.
- **Typical user:** Laboratory technician.
- **What to do:** Open the correct sample, select the configured test(s), enter the observed result fields and save the test run.
- **Expected result:** Test-run records and results are linked to the sample and remain pending review where the workflow requires it.
- **Evidence to capture:** Sample detail, test entry form and saved test-run status.
- **Checks:** The UI must not convert missing results into normal results. Record actual approved test outcomes only.

**Screenshot:** `[SCREENSHOT 13 — Laboratory test entry]`

### Screen 14 — Laboratory review / acceptance

- **Navigation:** Laboratory → pending test run → review action.
- **Purpose:** Record the required review of laboratory results.
- **Typical user:** Qualified reviewer under the production policy; demo Super User for a clearly marked demo-only review where configured.
- **What to do:** Inspect the test run and associated sample, review the recorded results, then choose the available review decision.
- **Expected result:** The review decision, reviewer identity, timestamp and audit metadata are recorded. A rejected or incomplete review must not be treated as accepted.
- **Evidence to capture:** Review detail, decision and audit information.
- **Checks:** Production must enforce independent review wherever required. A same-user demo review is not clinical authorization.

**Screenshot:** `[SCREENSHOT 14 — Laboratory review]`

### Screen 15 — Component processing

- **Navigation:** Blood Bank workspace → **Components**.
- **Purpose:** Process an eligible collected unit into its configured component record(s).
- **Typical user:** Authorized component-processing operator.
- **What to do:** Locate the processable unit, open the processing form, select the configured component type and enter the required processing details.
- **Expected result:** Component records are created in quarantine/pending state, linked to the source unit and traceable through their component codes.
- **Evidence to capture:** Processable-unit list, component-processing form and created component record.
- **Checks:** Component processing does not itself release stock. The source unit must meet the configured prerequisites.

**Screenshot:** `[SCREENSHOT 15 — Component processing]`

### Screen 16 — Component test entry and review

- **Navigation:** Components → select component → component test controls.
- **Purpose:** Capture and review required component-level test results.
- **Typical user:** Authorized test operator and reviewer according to production segregation rules.
- **What to do:** Select the component, enter the configured test results, save them, then complete the available review action with the appropriate authorized reviewer.
- **Expected result:** The component shows the required test/review evidence before release can be considered.
- **Evidence to capture:** Component details, test entry and review state.
- **Checks:** Missing, failed or unreviewed required tests must block release. Do not fabricate results to make the demo proceed.

**Screenshot:** `[SCREENSHOT 16 — Component testing and review]`

### Screen 17 — Blood-group provenance verification

- **Navigation:** Components → select component → blood-group verification action, where available.
- **Purpose:** Record the source and verification mode for the blood-group value associated with a component.
- **Typical user:** Authorized operator/reviewer according to configured policy.
- **What to do:** Inspect the component and enter/confirm the blood group only from the explicit approved source and workflow. In demo mode, enter the simulated value explicitly and retain the demo marker.
- **Expected result:** The component carries traceable blood-group provenance and verification mode.
- **Evidence to capture:** Component detail showing the blood group and provenance/verification mode.
- **Checks:** Blood group must never be inferred from a donor name, request, prior component or assumed value. Demo-entered values remain **DEMO — NOT CLINICAL**.

**Screenshot:** `[SCREENSHOT 17 — Blood-group verification]`

### Screen 18 — Component release decision

- **Navigation:** Components → select eligible component → release action.
- **Purpose:** Record the authorized release decision after all required checks.
- **Typical user:** Designated qualified release authorizer in production; demo Super User only for demo-mode records.
- **What to do:** Review component status, required test reviews, provenance and any configured release prerequisites. Use the release action only when the displayed requirements are satisfied.
- **Expected result:** The component transitions to the permitted released state, with authorizer and audit details. Demo-derived records retain the demo restriction.
- **Evidence to capture:** Release prerequisites, decision, resulting status and authorization mode.
- **Checks:** The system must block release when prerequisites are missing. Production must enforce the distinct authorized actor and segregation-of-duties policy. A demo release is not clinical authorization.

**Screenshot:** `[SCREENSHOT 18 — Component release]`

## 6. Inventory and request fulfilment screens

### Screen 19 — Inventory locations and component stock

- **Navigation:** Blood Bank workspace → **Inventory**.
- **Purpose:** View branch stock and manage storage locations.
- **Typical user:** Inventory manager / permitted blood-bank operator.
- **What to do:** Review the component stock table and location list. If permitted, create a location using a location code, name and type (for example STORAGE, QUARANTINE, PROCESSING or DISPATCH).
- **Expected result:** Locations are associated with the selected branch and component stock displays its component code, type, blood group, status, location, expiry and demo status where available.
- **Evidence to capture:** Location list, create-location form and component stock table.
- **Checks:** Only released components can be placed in STORAGE. Quarantined components can only be moved to QUARANTINE. Demo-derived components remain marked **DEMO — NOT CLINICAL**.

**Screenshot:** `[SCREENSHOT 19 — Inventory and locations]`

### Screen 20 — Inventory movement

- **Navigation:** Inventory → Move component to location.
- **Purpose:** Record a traceable movement of a component between permitted locations.
- **Typical user:** Inventory manager / user with inventory-location management permission.
- **What to do:** Select the component, choose an allowed destination location and provide a movement reason if appropriate. Submit the movement.
- **Expected result:** The component's location is updated and an inventory movement record is audited.
- **Evidence to capture:** Movement form and refreshed component row showing the destination.
- **Checks:** The existing location is not a valid destination for a no-op move. Status/location compatibility rules must be enforced by the server.

**Screenshot:** `[SCREENSHOT 20 — Inventory movement]`

### Screen 21 — Blood request queue

- **Navigation:** Blood Bank workspace → **Blood requests**.
- **Purpose:** Review public and hospital requests assigned to or visible to the selected branch.
- **Typical user:** Blood-bank request coordinator / authorized operator.
- **What to do:** Refresh the queue, select the request by its human-readable request number, inspect urgency, status and requested items, then open the request detail/actions.
- **Expected result:** The request is visible within the correct organization/branch scope.
- **Evidence to capture:** Queue showing request number, channel, urgency, status and item count.
- **Checks:** A request is not a reservation or an issued component. Do not expose internal UUIDs in user-facing demonstrations.

**Screenshot:** `[SCREENSHOT 21 — Blood request queue]`

### Screen 22 — Request operational review

- **Navigation:** Blood requests → select request → operational review.
- **Purpose:** Record the operational assessment and branch handling of the request.
- **Typical user:** Authorized request coordinator / blood-bank operator.
- **What to do:** Inspect the request and its items, then record the available operational review decision.
- **Expected result:** Request status history records the operational decision and actor.
- **Evidence to capture:** Request detail before and after review.
- **Checks:** Operational review is distinct from item-level clinical allocation review. It does not establish compatibility or clinical suitability.

**Screenshot:** `[SCREENSHOT 22 — Request operational review]`

### Screen 23 — Item-level allocation review

- **Navigation:** Blood requests → select request item → allocation review.
- **Purpose:** Record a decision for an individual requested component item under the configured policy version.
- **Typical user:** Designated qualified reviewer/authorizer in production; demo Super User only in demo mode.
- **What to do:** Review the item and the policy context shown by the application. Record the explicit decision exposed by the workflow.
- **Expected result:** Reservation is blocked unless the latest required item-level review is APPROVE.
- **Evidence to capture:** Item detail, policy version and recorded review decision.
- **Checks:** BloodLink records an authorized decision; it does not calculate or independently decide compatibility. A demo decision is not a clinical authorization.

**Screenshot:** `[SCREENSHOT 23 — Allocation review]`

### Screen 24 — Component reservation

- **Navigation:** Blood requests → approved item → reservation controls.
- **Purpose:** Reserve an eligible released component for an approved request item.
- **Typical user:** Authorized inventory/request operator.
- **What to do:** Open the approved request item, inspect available candidate components and reserve the selected eligible component using the available action.
- **Expected result:** A reservation record links the component to the request item. The component must not be counted as fulfilled until issue is recorded.
- **Evidence to capture:** Candidate list, reservation action and reservation result.
- **Checks:** Only eligible released stock may be reserved. Prevent double reservation and respect branch/organization scope. Demo stock must remain clearly labelled.

**Screenshot:** `[SCREENSHOT 24 — Component reservation]`

## 7. Issue, dispatch and delivery screens

### Screen 25 — Issues & dispatch workspace

- **Navigation:** Blood Bank workspace → **Issues & dispatch**.
- **Purpose:** Manage issue preparation, authorization, issue records, dispatch and delivery progress.
- **Typical user:** Inventory/issue operator and dispatch staff; demo Super User for simulated workflow.
- **What to do:** Locate the approved request/reservation, verify the component and request references, and open the permitted issue action.
- **Expected result:** The operator works from an explicit reservation/approved item rather than selecting arbitrary stock.
- **Evidence to capture:** Issues & dispatch page, request reference and reservation context.
- **Checks:** The demo banner and authorization mode must remain visible in the demo workflow.

**Screenshot:** `[SCREENSHOT 25 — Issues & dispatch]`

### Screen 26 — Issue preparation

- **Navigation:** Issues & dispatch → select reserved item → prepare issue.
- **Purpose:** Prepare an issue record for the reserved component(s).
- **Typical user:** Authorized issue-preparation operator.
- **What to do:** Select the relevant reservation and confirm the component/request details required by the form. Submit preparation.
- **Expected result:** An issue record is created in its preparation state and linked to the request and reservation.
- **Evidence to capture:** Issue preparation form and generated issue number.
- **Checks:** Preparation is not the same as authorization or final issue. Do not bypass missing reservation or review prerequisites.

**Screenshot:** `[SCREENSHOT 26 — Issue preparation]`

### Screen 27 — Issue authorization and issue recording

- **Navigation:** Issues & dispatch → prepared issue → authorization / issue action.
- **Purpose:** Record the required authorization and then the issue event.
- **Typical user:** Independent qualified authorizer and issue operator in production; demo Super User for simulated records.
- **What to do:** Review the prepared issue and use the authorization action permitted by the active mode. Complete the issue action only after the required authorization state is present.
- **Expected result:** The issue is recorded, the reservation is consumed according to the workflow and request fulfilment is counted at issue.
- **Evidence to capture:** Authorization state, issue number, status and actor/audit details.
- **Checks:** Production must retain independent qualified authorization where required. Same-user approval is permitted only as an explicitly labelled demo action and must not be represented as real authorization.

**Screenshot:** `[SCREENSHOT 27 — Issue authorization and recording]`

### Screen 28 — Dispatch creation

- **Navigation:** Issues & dispatch → issued record → create dispatch.
- **Purpose:** Create a traceable dispatch linked to the issue and destination.
- **Typical user:** Dispatch staff / authorized operator.
- **What to do:** Select the issued record and enter the dispatch details requested by the application. Submit and note the generated dispatch reference.
- **Expected result:** A dispatch record is created and linked to the issue/request.
- **Evidence to capture:** Dispatch creation form and generated dispatch number.
- **Checks:** Dispatch must be based on an issued record, not merely a request or reservation. Preserve the demo marker for simulated records.

**Screenshot:** `[SCREENSHOT 28 — Dispatch creation]`

### Screen 29 — Dispatch status tracking

- **Navigation:** Issues & dispatch → select dispatch → status action.
- **Purpose:** Record dispatch progress through the configured status transitions.
- **Typical user:** Dispatch staff / permitted operator.
- **What to do:** Open the correct dispatch and record only the next valid status exposed by the application (for example, dispatched or in transit where configured).
- **Expected result:** Each transition is stored with actor, timestamp and audit metadata.
- **Evidence to capture:** Dispatch row/detail before and after each transition.
- **Checks:** Do not skip required transitions or report delivery before receipt is confirmed.

**Screenshot:** `[SCREENSHOT 29 — Dispatch status tracking]`

### Screen 30 — Hospital delivery confirmation

- **Navigation:** Hospital workspace → **Deliveries** (for the receiving hospital); the blood-bank dispatch record remains available in Issues & dispatch.
- **Purpose:** Record receipt by the hospital and close the delivery workflow.
- **Typical user:** Authorized hospital recipient/member; demo delivery confirmation only for test records.
- **What to do:** Locate the matching delivery/dispatch, verify the reference and enter the receiver/condition information requested by the form. Submit the confirmation.
- **Expected result:** Delivery confirmation is stored against the dispatch, with receiver, timestamp and condition where provided. The blood-bank view reflects the resulting delivery state.
- **Evidence to capture:** Hospital delivery list, confirmation form and final DELIVERED state.
- **Checks:** Only an authorized receiving organization should confirm its delivery. A demo confirmation is not evidence of a real-world transfusion or clinical receipt.

**Screenshot:** `[SCREENSHOT 30 — Delivery confirmation]`

## 8. Hospital-side screens (requesting and receiving organization)

The hospital workspace is separate from the blood-bank workspace and is scoped to the selected hospital organization.

| Screen | Navigation | Purpose / evidence |
|---|---|---|
| Hospital overview | `/hospital` → Overview | Review recent hospital requests and workspace context. |
| Hospital blood requests | Hospital → Blood requests | Submit/track requests as an authorized hospital member; capture request number and status. |
| Deliveries | Hospital → Deliveries | View dispatches/deliveries and record authorized receipt confirmation. |
| Departments | Hospital → Departments | View configured departments where permission/data is available. |
| Users | Hospital → Users | Review hospital memberships and their account/membership states. |
| ERP / HIS | Hospital → ERP / HIS | Open API documentation and manage authorized integration access through the supported API/client workflow. |

**Screenshots:** `[SCREENSHOT H1 — Hospital overview]`, `[SCREENSHOT H2 — Hospital requests]`, `[SCREENSHOT H3 — Hospital deliveries]`, `[SCREENSHOT H4 — Hospital users and integrations]`

## 9. Demo Super User operating procedure

1. Sign in once using the configured demo account.
2. Open the Blood Bank workspace.
3. Select the demo blood-bank organization and branch.
4. Confirm the **DEMO SUPER USER MODE ACTIVE** notice.
5. Perform the workflow using clearly identified test donors, test requests and simulated data.
6. Where the UI asks for a blood group, enter the simulated value explicitly; never assume or infer it.
7. Review the demo marker on component, inventory, issue and dispatch records.
8. Complete the simulated delivery confirmation only for the matching demo dispatch.
9. Preserve the audit trail and label every exported screenshot/report as demo evidence.

Demo Super User mode is a demonstration convenience, not the production authorization model. Production role assignments, organization/branch scoping, qualified reviewers and independent approvals must remain enforced by the server.

## 10. Screenshot and recording checklist

Capture one screenshot after each meaningful screen state. Use synthetic data and mask names, emails, phone numbers, patient references, access tokens and any real donor/recipient information.

| Capture ID | Screen / evidence | Captured? |
|---|---|---|
| 01–06 | Home, sign-in, donor registration, donor dashboard, request centre, Blood Bank workspace | [ ] |
| 07–10 | Appointment slot/queue, check-in, assessment, collection | [ ] |
| 11–14 | Sample registration, catalogue, test entry, laboratory review | [ ] |
| 15–18 | Component processing, component tests, blood-group provenance, release | [ ] |
| 19–24 | Inventory, movement, request queue, operational review, allocation review, reservation | [ ] |
| 25–30 | Issues & dispatch, issue preparation, authorization/issue, dispatch creation, status tracking, delivery confirmation | [ ] |
| H1–H4 | Hospital overview, requests, deliveries, users/integrations | [ ] |

### Recommended screen-recording sequence

- **Recording A — Donor to collection:** Screens 01–10.
- **Recording B — Laboratory to released component:** Screens 11–18.
- **Recording C — Inventory to reservation:** Screens 19–24.
- **Recording D — Issue to dispatch and delivery:** Screens 25–30 and hospital delivery confirmation.
- **Recording E — Hospital request journey:** Hospital overview, request submission, request tracking and delivery.

For each recording, show the page title and organization/branch context, perform one action at a time, pause on the resulting status, and show the generated human-readable reference. Do not record passwords, tokens, real personal data or private clinical information.

## 11. Common troubleshooting and expected controls

| Situation | Expected handling |
|---|---|
| Workspace is inaccessible | Check sign-in, active membership, organization type, selected branch and server-side permission. |
| Queue is empty | Confirm organization/branch context, record status and refresh; do not create duplicate records to make a queue appear populated. |
| Appointment action is rejected | Recheck slot, appointment time, branch and current appointment status. |
| Sample or component is not eligible | Verify the upstream collection/sample/test/review state. Do not bypass the prerequisite. |
| Laboratory review returns conflict | Refresh the record and confirm whether another action or status transition has already occurred. |
| Component release is blocked | Inspect required catalogue entries, test results, independent reviews and provenance. |
| Reservation is blocked | Confirm item-level allocation review is APPROVE and the component is released, available and not already reserved. |
| Issue cannot be authorized | Confirm reservation and issue-preparation state, and verify the required authorizer/segregation policy. |
| Dispatch cannot be created | Confirm that issue is recorded and that the selected issue is eligible for dispatch. |
| Delivery confirmation is rejected | Verify the dispatch, receiving hospital scope, current dispatch status and authorized receiving user. |

## 12. Implementation references

The guide is based on the current repository structure and implementation, including:

- `frontend/app/page.js` — public landing page.
- `frontend/app/login/` — sign-in route.
- `frontend/app/donor/` and `frontend/app/donor-dashboard.js` — donor/personal experience.
- `frontend/app/requests/page.js` — public/hospital request centre.
- `frontend/app/blood_bank/page.js` and `frontend/components/workspace-portal.js` — blood-bank workspace and operational tabs.
- `frontend/app/hospital/page.js` — hospital workspace.
- `document/API_SPECIFICATION.md` — API contract.
- `document/HIGH_LEVEL_DESIGN.md` and `document/LOW_LEVEL_DESIGN.md` — system design.
- `document/IMPLEMENTATION_STATUS.md` — implemented capabilities and release boundaries.

This is a user/workflow guide, not a substitute for the API specification, approved clinical SOPs, regulatory review or production acceptance testing. If a label or action differs in the running application, the running application and current API contract take precedence; update this guide with the verified screen name and screenshot.
