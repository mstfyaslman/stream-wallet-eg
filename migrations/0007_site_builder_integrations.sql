CREATE TABLE IF NOT EXISTS site_builder_integration_requests (
  id TEXT PRIMARY KEY,
  key_id TEXT NOT NULL REFERENCES site_builder_keys(id),
  provider TEXT NOT NULL,
  environment TEXT NOT NULL,
  purpose TEXT NOT NULL,
  required_secret_names TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  admin_note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_site_builder_integrations_status
  ON site_builder_integration_requests(status, created_at);