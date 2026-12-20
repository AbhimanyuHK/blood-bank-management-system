-- TEMPLATE ONLY: do not activate test catalogue entries without clinical governance approval.
-- Replace placeholders with the exact approved local laboratory protocol details.
USE blood_bank;

-- Example insert is intentionally disabled until an authorized laboratory owner fills in values:
-- INSERT INTO lab_test_catalog
--   (test_code,name,description,is_required,active_from,active_to,status,protocol_version)
-- VALUES
--   ('REPLACE_WITH_APPROVED_CODE','REPLACE_WITH_APPROVED_NAME',
--    'Approved local test description',TRUE,'2027-01-01',NULL,'DRAFT','REPLACE_WITH_PROTOCOL_VERSION');
--
-- After independent review and approval, an authorized database administrator may set
-- status='ACTIVE' for the approved version and retire superseded versions.
