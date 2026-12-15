-- Record partner consent reviewed by the platform owner before issuing builder access.
ALTER TABLE site_builder_keys ADD COLUMN consent_submission_id TEXT;

CREATE TABLE IF NOT EXISTS stream_partner_consents (
  id TEXT PRIMARY KEY,
  jotform_submission_id TEXT NOT NULL UNIQUE,
  form_version TEXT NOT NULL DEFAULT 'SW-SALES-PARTNER-CONSENT-v1.0',
  status TEXT NOT NULL CHECK (status IN ('approved', 'rejected', 'pending')),
  reviewed_by TEXT NOT NULL,
  reviewed_at TEXT NOT NULL DEFAULT (datetime('now')),
  review_note TEXT
);
CREATE INDEX IF NOT EXISTS idx_stream_partner_consents_status
  ON stream_partner_consents(status, reviewed_at);
