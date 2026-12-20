# Seed and development bootstrap scripts

The migration runner does not automatically grant roles permissions or activate users.

## Development-only administrator bootstrap

1. Register a user through the web portal.
2. Edit `development_bootstrap.sql` and replace the email placeholder.
3. Execute it only against a disposable development database.
4. Execute `dev_role_permissions.sql` to install the sample role-permission matrix.
5. Log in again. The user is now the development platform administrator.

This bootstrap bypasses normal account verification and self-assigns platform administration. Never run it in production or a shared environment.

## Configure a blood-bank workflow for testing

1. Use the platform administrator to create a blood-bank organization.
2. Approve the organization.
3. Create a branch and activate it.
4. Use the owner membership created with the organization to assign operational roles to other active users.
5. Configure approved lab test catalogue entries using `lab_test_catalog_template.sql`; leave entries DRAFT until the qualified laboratory owner approves them.
6. Assign branch-scoped roles and provide the branch/organization UUIDs to the Operations workspace.

`dev_role_permissions.sql` is a sample convenience matrix, not a production governance approval. Review `document/ROLE_PERMISSION_MATRIX.md` and customize it before use in any real environment.


The V013 migration adds public UUIDs to inventory locations, laboratory test runs and component test results. Use those UUIDs in API paths; internal numeric primary keys are not public API identifiers.
