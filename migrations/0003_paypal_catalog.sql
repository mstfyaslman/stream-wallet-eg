-- PayPal Checkout catalog. Prices are controlled by the server, never the browser.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS payment_catalog (
  service_ref TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  currency TEXT NOT NULL DEFAULT 'EGP' CHECK (currency = 'EGP'),
  active INTEGER NOT NULL DEFAULT 0 CHECK (active IN (0,1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_payment_catalog_active
  ON payment_catalog(active, service_ref);
