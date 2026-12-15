CREATE TABLE IF NOT EXISTS stream_owner_profile (
 id TEXT PRIMARY KEY CHECK (id = 'owner'),
 encrypted_profile TEXT NOT NULL,
 updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);