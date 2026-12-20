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
