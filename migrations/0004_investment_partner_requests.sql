-- Stream Wallet: owner-reviewed bank, brokerage and investor-interest requests.
-- This migration stores expressions of interest only; it does not create securities or payment accounts.
CREATE TABLE IF NOT EXISTS investment_partner_requests (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('bank_partner','broker_partner','investor_interest')),
  organization TEXT NOT NULL,
  contact TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  license_verified INTEGER NOT NULL DEFAULT 0 CHECK (license_verified IN (0,1)),
  verification_reference TEXT NOT NULL DEFAULT '',
  decision_note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT,
  reviewed_by TEXT
);
CREATE INDEX IF NOT EXISTS idx_investment_partner_requests_status_created
ON investment_partner_requests (status, created_at DESC);
CREATE TABLE IF NOT EXISTS investment_partner_audit (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('approved','rejected')),
  actor TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  verification_reference TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (request_id) REFERENCES investment_partner_requests(id)
);
CREATE INDEX IF NOT EXISTS idx_investment_partner_audit_request
ON investment_partner_audit (request_id, created_at DESC);
