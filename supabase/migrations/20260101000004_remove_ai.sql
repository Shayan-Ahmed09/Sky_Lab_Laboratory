-- Removes the retired report-generation columns and statuses from databases
-- created with the original migration. Safe to run more than once.
ALTER TABLE reports DROP COLUMN IF EXISTS ai_draft;
ALTER TABLE reports DROP COLUMN IF EXISTS ai_approved;
ALTER TABLE reports DROP COLUMN IF EXISTS ai_provider;
ALTER TABLE reports DROP COLUMN IF EXISTS ai_model;
ALTER TABLE reports DROP COLUMN IF EXISTS ai_generated_at;

UPDATE reports
   SET status = 'processing_review'
 WHERE status IN ('ai_review_pending', 'awaiting_admin_publication');

ALTER TABLE reports DROP CONSTRAINT IF EXISTS reports_status_check;
ALTER TABLE reports
  ADD CONSTRAINT reports_status_check
  CHECK (status IN ('uploaded', 'processing_review', 'published', 'superseded'));
