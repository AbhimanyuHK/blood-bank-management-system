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

`V001__identity_and_access.sql` and `V002__organizations_and_facilities.sql` are implemented. V003–V009 are planned filenames, not implemented migrations. Review each migration before applying it. Record applied versions in `schema_migrations`; do not modify an applied file.

## V001 scope and notes

V001 creates `users`, `user_credentials`, `refresh_tokens`, `roles`, `permissions`, `role_permissions`, `organizations`, `organization_memberships`, and `user_role_assignments`. It seeds built-in role and permission catalogue rows but intentionally does not grant permissions to roles. Those grants require explicit approval of the role/permission matrix. `branch_id` on role assignments is added in V002 with a composite foreign key to enforce branch/organization ownership. The application must still validate role scope (platform versus organization), organization type, membership, and whether the selected role is valid for a blood-bank branch.


## V002 scope and notes

V002 creates blood_banks and hospitals as one-to-one organization profile tables, plus blood_bank_branches and hospital_departments. It adds nullable branch_id to user_role_assignments. A composite foreign key from (branch_id, organization_id) to the branch's unique (id, organization_id) key prevents assigning a branch from another organization. A CHECK constraint requires organization_id whenever branch_id is populated.

The migration does not enforce that a profile's organization has the matching organization_type, nor that an assigned role is appropriate for that organization or branch. The organization and authorization services must enforce those rules. Apply V002 only after V001. MySQL DDL can implicitly commit; take a backup and inspect the schema before using forward-repair steps if execution is interrupted.
