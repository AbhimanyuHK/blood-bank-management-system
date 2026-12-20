-- V014: Item-level clinical allocation review traceability.
-- Component allocation must be explicitly reviewed under an approved policy; no compatibility is inferred.
-- MySQL DDL may implicitly commit; back up before applying.
USE blood_bank;

ALTER TABLE request_reviews
  ADD COLUMN request_item_id BIGINT UNSIGNED NULL AFTER blood_request_id,
  ADD KEY ix_request_reviews_item_time (request_item_id, reviewed_at),
  ADD CONSTRAINT fk_request_reviews_item FOREIGN KEY (request_item_id)
    REFERENCES blood_request_items(id) ON UPDATE RESTRICT ON DELETE RESTRICT;

INSERT INTO schema_migrations (version, description, checksum, execution_time_ms)
VALUES ('V014', 'Item-level clinical allocation review traceability', NULL, 0);
