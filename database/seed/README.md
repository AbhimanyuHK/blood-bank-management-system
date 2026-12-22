# Development/test demo data

All accounts below are synthetic and must only be used on isolated development/test databases.

Set in the repository-root `.env`:
```env
APP_ENV=development
DB_SEED_DEMO_DATA=true
# Optional password override:
DEMO_TEST_PASSWORD=BloodBankDemo!2026
```
Then run `npm run db:migrate`. The migration runner applies pending migrations and invokes the seed after migrations. To seed again independently, run `npm run db:seed:demo`. Both paths are idempotent. Set `DB_SEED_DEMO_DATA=false` to disable seeding. Production and any `NODE_ENV=production` process are rejected.

Default password for all accounts: **BloodBankDemo!2026**. Password hashes are generated with bcryptjs (12 rounds); plaintext is not stored.

| Role | Username |
|---|---|
| Platform administrator | platform.admin@bloodbank.test |
| Blood bank administrator | bb.admin@bloodbank.test |
| Blood bank staff | bb.staff@bloodbank.test |
| Donor coordinator | donor.coordinator@bloodbank.test |
| Medical officer | medical.officer@bloodbank.test |
| Lab technician | lab.tech@bloodbank.test |
| Inventory manager | inventory.manager@bloodbank.test |
| Dispatch staff | dispatch.staff@bloodbank.test |
| Compliance auditor | compliance@bloodbank.test |
| Hospital administrator | hospital.admin@bloodbank.test |
| Hospital coordinator | hospital.coordinator@bloodbank.test |
| Doctor | doctor@bloodbank.test |
| Hospital staff | hospital.staff@bloodbank.test |
| Public donor | donor.one@bloodbank.test |
| Public requester | requester@bloodbank.test |

Creates one active demo blood bank and branch, one active hospital and Emergency Department, scoped memberships/roles, and one potential donor whose blood group is unknown. Public users receive no administrative role.

No clinical assessment, lab result, component release, inventory stock, appointment, patient, request, or dispatch is fabricated. Create those through the application's business workflows and authorized clinical policy.

Seeded demo user credentials are reset to the configured demo password on each seed run. Existing non-demo users are not modified. These well-known credentials are never suitable for production.


## Laboratory catalogue workflows

### Development/test simulation only

The simulated catalogue contains synthetic workflow labels only; it does not define real clinical tests, thresholds, interpretations or release criteria. On an isolated development database, add this to `.env`:

```env
APP_ENV=development
DB_SEED_SIMULATED_LAB_CATALOGUE=true
```

After applying migrations through V017, run:

```powershell
npm run db:seed:simulated-lab-catalogue
```

Restart the backend. The Laboratory test selector will show entries labelled **SIMULATED — NOT FOR CLINICAL USE**. To hide them again, set `DB_SEED_SIMULATED_LAB_CATALOGUE=false` and restart the backend. The rows remain tagged SIMULATED in the database and cannot be used by production catalogue queries. Never copy simulated results into a real blood bank workflow.

### Real catalogue

The Blood Bank Super User can create and submit real catalogue drafts using the Laboratory workspace. A separate user with the Medical Officer role and the `laboratory.catalog.approve` permission must approve the submitted entry and provide the formal approval reference. The author cannot approve their own entry. Only approved, effective, organization-scoped real entries appear in the real test selector.
