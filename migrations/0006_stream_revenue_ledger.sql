-- Stream Wallet revenue ledger (additive only).
-- This records business revenue separately from customer wallet balances.
-- No rows are created automatically and no money is collected by this migration.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS business_revenue_entries (
  entry_id TEXT PRIMARY KEY,
  source_type TEXT NOT NULL
    CHECK (source_type IN ('payment_order','subscription','merchant_service','partner','manual')),
  source_ref TEXT,
  payment_order_id TEXT REFERENCES payment_orders(id),
  provider TEXT NOT NULL DEFAULT 'manual'
    CHECK (provider IN ('paypal','xpay','kashier','bank','manual')),
  event_type TEXT NOT NULL
    CHECK (event_type IN ('transaction_fee','subscription','merchant_service','partner_revenue','provider_fee','tax','refund','adjustment')),
  direction TEXT NOT NULL CHECK (direction IN ('credit','debit')),
  gross_amount_minor INTEGER NOT NULL DEFAULT 0 CHECK (gross_amount_minor >= 0),
  revenue_amount_minor INTEGER NOT NULL DEFAULT 0 CHECK (revenue_amount_minor >= 0),
  provider_fee_minor INTEGER NOT NULL DEFAULT 0 CHECK (provider_fee_minor >= 0),
  tax_amount_minor INTEGER NOT NULL DEFAULT 0 CHECK (tax_amount_minor >= 0),
  net_amount_minor INTEGER NOT NULL DEFAULT 0 CHECK (net_amount_minor >= 0),
  currency TEXT NOT NULL DEFAULT 'EGP' CHECK (currency = 'EGP'),
  environment TEXT NOT NULL DEFAULT 'manual' CHECK (environment IN ('sandbox','live','manual')),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','confirmed','settled','refunded','failed')),
  idempotency_key TEXT NOT NULL UNIQUE,
  settlement_reference TEXT,
  created_at TEXT NOT NULL,
  confirmed_at TEXT,
  settled_at TEXT,
  refunded_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_business_revenue_status_date
  ON business_revenue_entries(status, environment, created_at);
CREATE INDEX IF NOT EXISTS idx_business_revenue_source
  ON business_revenue_entries(source_type, source_ref);
CREATE INDEX IF NOT EXISTS idx_business_revenue_payment
  ON business_revenue_entries(payment_order_id);

CREATE TABLE IF NOT EXISTS stream_sales_plans (
  plan_ref TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  billing_period TEXT NOT NULL CHECK (billing_period IN ('daily','monthly')),
  price_minor INTEGER NOT NULL CHECK (price_minor > 0),
  currency TEXT NOT NULL DEFAULT 'EGP' CHECK (currency = 'EGP'),
  active INTEGER NOT NULL DEFAULT 0 CHECK (active IN (0,1)),
  provider_approved INTEGER NOT NULL DEFAULT 0 CHECK (provider_approved IN (0,1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_stream_sales_plans_active
  ON stream_sales_plans(active, provider_approved, billing_period);
