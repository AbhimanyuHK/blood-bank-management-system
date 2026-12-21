# Role-based UI and release plan

## User-facing workspaces

- **Donor portal**: donor profile, branch discovery, appointment booking/cancellation and personal donation journey.
- **Recipient portal**: public request submission and own-request tracking. Public users cannot approve, allocate, reserve or issue blood components.
- **Hospital portal**: membership-scoped hospital requests, department access and delivery tracking. Organization context is selected by display name from the authenticated membership list.
- **Blood bank portal**: branch-scoped appointment coordination, requests, inventory, laboratory, components and issue queues.
- **Platform administration**: platform-scoped organization directory. It does not confer clinical permissions.

## Context and identifier handling

The UI displays organization, branch and hospital names. It stores the corresponding public identifiers only as application state and sends them in API context headers. It never asks a normal user to type UUIDs. The server continues to validate organization membership, branch scope and permission on every protected endpoint.

The authenticated identity endpoint now returns active organization memberships, assigned roles, branch labels and role-derived permission codes. The client uses this data for navigation and context selection; it is not an authorization boundary.

## Six delivery priorities

1. Role-aware navigation, membership and branch selectors, and removal of raw API-console use.
2. Donor and public recipient journeys, including branch search, appointments and request tracking.
3. Blood-bank operational work queues for appointments, requests, inventory, laboratory, components and issues.
4. Hospital request workspace and integration entry point.
5. Platform organization directory, separate from clinical operations.
6. Production integrations and governance: email/SMS verification and delivery, reliable webhooks/outbox workers, private document storage and malware scanning, complete audit population, secret vault, monitoring, backup/restore drills, incident response and regulatory review.

## Important release boundaries

- The UI does not make donor eligibility, compatibility, laboratory interpretation, prioritization or component-release decisions.
- Clinical catalogues, protocol versions, test interpretation and release authority must be configured and approved by qualified blood-bank professionals.
- A public request submission is not a promise of availability or fulfilment.
- Production email/SMS, webhooks, private object storage, monitoring and backup automation require real provider credentials, deployment infrastructure and operational ownership. The codebase must not claim these external services are live until configured and verified.
- Organization and branch IDs remain internal transport values. Human-readable names are the only values presented to ordinary users.
- Role visibility in the frontend is convenience only; backend permissions and tenant checks remain authoritative.
