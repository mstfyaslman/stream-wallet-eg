CREATE TABLE IF NOT EXISTS site_builder_keys (
  id TEXT PRIMARY KEY,
  owner_key TEXT NOT NULL,
  label TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  token_prefix TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  revoked_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_site_builder_keys_owner
  ON site_builder_keys(owner_key, created_at);

CREATE TABLE IF NOT EXISTS site_builder_sites (
  key_id TEXT PRIMARY KEY REFERENCES site_builder_keys(id) ON DELETE CASCADE,
  site_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);