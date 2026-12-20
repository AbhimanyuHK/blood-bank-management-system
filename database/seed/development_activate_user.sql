-- DEVELOPMENT ONLY. Activate a test account without granting platform privileges.
-- Register the user first, then replace the email below.
USE blood_bank;
SET @test_user_email = 'replace-with-your-test-user@example.com';
UPDATE users
SET account_status='ACTIVE',
    email_verified_at=COALESCE(email_verified_at,UTC_TIMESTAMP(3))
WHERE LOWER(email)=LOWER(@test_user_email);
SELECT public_id,email,account_status
FROM users WHERE LOWER(email)=LOWER(@test_user_email);
