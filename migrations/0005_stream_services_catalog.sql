-- Safe additive migration for the existing /api/stream-services/catalog endpoint.
-- All services remain pending until an authorized provider integration is approved and tested.
CREATE TABLE IF NOT EXISTS stream_services (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  provider_status TEXT NOT NULL DEFAULT 'pending',
  visible INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 100,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_stream_services_visible_sort
ON stream_services (visible, sort_order, name);
