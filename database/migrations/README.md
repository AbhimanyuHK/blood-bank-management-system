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

`V001__identity_and_access.sql` is implemented. V002–V009 are planned filenames, not implemented migrations. Review each migration before applying it. Record applied versions in `schema_migrations`; do not modify an applied file.

## V001 scope and notes

V001 creates `users`, `user_credentials`, `refresh_tokens`, `roles`, `permissions`, `role_permissions`, `organizations`, `organization_memberships`, and `user_role_assignments`. It seeds built-in role and permission catalogue rows but intentionally does not grant permissions to roles. Those grants require explicit approval of the role/permission matrix. `branch_id` on role assignments and its foreign key are deferred to V002, when blood-bank branches are created. The application must validate role scope (platform versus organization) and organization/branch ownership.
