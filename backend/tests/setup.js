'use strict';
process.env.NODE_ENV ||= 'test';
process.env.DB_USER ||= 'test_user';
process.env.DB_PASSWORD ||= 'test_password';
process.env.DB_NAME ||= 'blood_bank';
process.env.JWT_ACCESS_SECRET ||= 'test-only-secret-with-at-least-thirty-two-characters';
process.env.CORS_ORIGINS ||= 'http://localhost:3000';
