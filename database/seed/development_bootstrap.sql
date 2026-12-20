-- DEVELOPMENT ONLY. Never run this script in production.
-- Register your intended administrator first, then replace the email below.
USE blood_bank;
SET @bootstrap_email = 'replace-with-your-development-admin@example.com';
SET @bootstrap_user_id = (
  SELECT id FROM users WHERE LOWER(email)=LOWER(@bootstrap_email) LIMIT 1
);
UPDATE users
SET account_status='ACTIVE',
    email_verified_at=COALESCE(email_verified_at,UTC_TIMESTAMP(3))
WHERE id=@bootstrap_user_id;
INSERT IGNORE INTO user_role_assignments
  (user_id,role_id,organization_id,branch_id,assigned_by_user_id)
SELECT @bootstrap_user_id,r.id,NULL,NULL,@bootstrap_user_id
FROM roles r
WHERE r.code='PLATFORM_SUPER_ADMIN'
  AND @bootstrap_user_id IS NOT NULL;
SELECT id,public_id,email,account_status
FROM users WHERE id=@bootstrap_user_id;
SELECT r.code AS assigned_role,ura.created_at
FROM user_role_assignments ura JOIN roles r ON r.id=ura.role_id
WHERE ura.user_id=@bootstrap_user_id AND ura.revoked_at IS NULL;
