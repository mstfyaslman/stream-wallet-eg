-- Durable XPay webhook inbox. Receipt is not proof of a completed payment.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS xpay_webhook_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  payload_sha256 TEXT NOT NULL,
  processing_status TEXT NOT NULL DEFAULT 'received'
    CHECK (processing_status IN ('received','processing','processed','ignored','failed')),
  notification_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (notification_status IN ('pending','sent','failed','not_configured')),
  received_at TEXT NOT NULL,
  processed_at TEXT,
  failure_code TEXT
);

CREATE INDEX IF NOT EXISTS idx_xpay_events_status_received
  ON xpay_webhook_events(processing_status, received_at);

CREATE INDEX IF NOT EXISTS idx_xpay_events_notification
  ON xpay_webhook_events(notification_status, received_at);
