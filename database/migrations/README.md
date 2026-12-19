# Versioned schema migrations

Place ordered schema-change scripts here. Suggested initial sequence:

- `V001__identity_and_access.sql`
- `V002__organizations_and_facilities.sql`
- `V003__donors_and_appointments.sql`
- `V004__donations_and_collection.sql`
- `V005__laboratory_and_components.sql`
- `V006__inventory_and_reservations.sql`
- `V007__blood_requests.sql`
- `V008__issue_and_distribution.sql`
- `V009__integrations_audit_and_notifications.sql`

These are planned filenames, not implemented migrations. Create and review each migration before applying it. Record applied versions in `schema_migrations`; do not modify an applied file.
