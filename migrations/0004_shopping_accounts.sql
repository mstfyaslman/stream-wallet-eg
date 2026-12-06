-- Cloudflare D1: saved shopping stores scoped to the authenticated Stream Wallet customer.
CREATE TABLE IF NOT EXISTS shopping_accounts (
  user_key TEXT NOT NULL,
  store_key TEXT NOT NULL,
  store_name TEXT NOT NULL,
  account_hint TEXT NOT NULL DEFAULT '',
  account_url TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_key, store_key)
);
CREATE INDEX IF NOT EXISTS idx_shopping_accounts_user_updated
ON shopping_accounts (user_key, updated_at DESC);
