-- Stream Wallet security audit trail (additive; does not alter existing tables).
CREATE TABLE IF NOT EXISTS security_events (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 user_id TEXT NOT NULL,
 username TEXT,
 event_type TEXT NOT NULL CHECK (event_type IN ('session_observed','lost_card_reported')),
 event_time TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 device_summary TEXT,
 browser_language TEXT,
 timezone TEXT,
 country_code TEXT,
 session_ref TEXT,
 details_json TEXT
);
CREATE INDEX IF NOT EXISTS idx_security_events_user_time ON security_events(user_id,event_time DESC);
CREATE INDEX IF NOT EXISTS idx_security_events_type_time ON security_events(event_type,event_time DESC);
