# Demo Super User mode

BloodLink supports a single-login demonstration workflow for a Blood Bank Super User. It is intentionally separate from production clinical authorization.

## Enable locally

In the repository-root `.env` file, set:

```dotenv
NODE_ENV=development
DEMO_SUPER_USER_MODE=true
```

Restart the backend after changing environment variables. The flag defaults to `false`. Startup fails if it is enabled while `NODE_ENV=production`.

Apply the database migration:

```powershell
npm run db:migrate
npm run db:migrate:status
```

Sign in with the Blood Bank Super User account and select its assigned blood bank and branch. The server grants the Super User the Blood Bank organization-scoped workflow permissions without granting Platform Admin or Hospital permissions. The account must still have an active Blood Bank Super User assignment and active organization membership.

## What the demo account can do

The same login can operate donor appointments/check-in, collection, laboratory sample and test entry, catalogue setup and approval, component processing and testing, review, release, inventory, requests, issue and dispatch workflows.

Demo mode permits same-user catalogue approval, laboratory review, component-test review and release so a presenter does not need to switch accounts. All such actions are persisted with explicit `DEMO` mode markers and should be displayed as demo approvals, not clinical authorizations.

Real catalogue tests remain required for the component workflow. Simulated laboratory catalogue entries and their results remain ineligible for component processing. Demo mode does not create or invent test results or determine clinical suitability.

## Production behaviour

Set `DEMO_SUPER_USER_MODE=false` (or omit it). Production startup rejects `DEMO_SUPER_USER_MODE=true`. Production retains permission-based access, qualified clinical reviewer requirements, independent review and independent release authorization. Demo approvals are not a substitute for required clinical authorization, validated SOPs, or local regulatory requirements.

## Audit markers

- Catalogue approval: `lab_test_catalog.approval_mode`
- Laboratory review: `lab_test_runs.review_mode` and `reviewed_by_role_code`
- Component test review: `component_test_results.review_mode` and `reviewed_by_role_code`
- Component release: `component_release_decisions.decision_mode`

Values are `DEMO`, `INDEPENDENT`, or `CLINICAL` as applicable. Existing records receive safe defaults during migration.
