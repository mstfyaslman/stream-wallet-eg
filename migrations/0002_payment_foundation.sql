-- Stream Wallet payment foundation.
-- This migration creates durable records only. It does not enable checkout,
-- capture funds, credit wallet balances, or grant service access.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS payment_orders (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider IN ('paypal')),
  environment TEXT NOT NULL CHECK (environment IN ('sandbox','live')),
  customer_ref TEXT NOT NULL,
  service_ref TEXT NOT NULL,
  provider_order_id TEXT UNIQUE,
  provider_capture_id TEXT UNIQUE,
  idempotency_key TEXT NOT NULL UNIQUE,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  currency TEXT NOT NULL CHECK (currency = 'EGP'),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','captured','failed','cancelled','refunded')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  captured_at TEXT,
  failure_code TEXT
);

CREATE INDEX IF NOT EXISTS idx_payment_orders_customer_created
  ON payment_orders(customer_ref, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_orders_status_created
  ON payment_orders(status, created_at);

CREATE TABLE IF NOT EXISTS payment_webhook_events (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider IN ('paypal')),
  provider_event_id TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  provider_order_id TEXT,
  provider_capture_id TEXT,
  signature_verified INTEGER NOT NULL DEFAULT 0
    CHECK (signature_verified IN (0,1)),
  payload_sha256 TEXT NOT NULL,
  processing_status TEXT NOT NULL DEFAULT 'received'
    CHECK (processing_status IN ('received','verified','processed','ignored','failed')),
  received_at TEXT NOT NULL,
  processed_at TEXT,
  failure_code TEXT
);

CREATE INDEX IF NOT EXISTS idx_payment_webhooks_order
  ON payment_webhook_events(provider_order_id);
CREATE INDEX IF NOT EXISTS idx_payment_webhooks_status
  ON payment_webhook_events(processing_status, received_at);

-- Append-only financial event journal. A wallet balance must never be derived
-- from browser input; future balance changes must be posted by verified,
-- idempotent server-side events only.
CREATE TABLE IF NOT EXISTS payment_journal (
  id TEXT PRIMARY KEY,
  payment_order_id TEXT NOT NULL REFERENCES payment_orders(id),
  event_type TEXT NOT NULL
    CHECK (event_type IN ('capture','refund','reversal','chargeback')),
  provider_reference TEXT NOT NULL UNIQUE,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  currency TEXT NOT NULL CHECK (currency = 'EGP'),
  source_webhook_event_id TEXT UNIQUE REFERENCES payment_webhook_events(id),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_payment_journal_order
  ON payment_journal(payment_order_id, created_at);

CREATE TRIGGER IF NOT EXISTS payment_journal_no_update
BEFORE UPDATE ON payment_journal
BEGIN
  SELECT RAISE(ABORT, 'payment_journal is append-only');
END;

CREATE TRIGGER IF NOT EXISTS payment_journal_no_delete
BEFORE DELETE ON payment_journal
BEGIN
  SELECT RAISE(ABORT, 'payment_journal is append-only');
END;
