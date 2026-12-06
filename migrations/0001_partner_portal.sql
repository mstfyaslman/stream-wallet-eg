PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS partners (
 id TEXT PRIMARY KEY, legal_name TEXT NOT NULL, display_name TEXT NOT NULL,
 country_code TEXT NOT NULL DEFAULT 'EG', website_url TEXT NOT NULL,
 business_category TEXT NOT NULL, business_description TEXT NOT NULL,
 representative_name TEXT NOT NULL, representative_email TEXT NOT NULL,
 representative_phone TEXT, entity_type TEXT, registration_number TEXT, tax_number TEXT,
 status TEXT NOT NULL DEFAULT 'email_unverified'
 CHECK(status IN ('draft','email_unverified','pending_review','needs_information','bank_review','legal_review','approved_for_listed_services','integration_testing','live','suspended','rejected','closed')),
 email_verified_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 UNIQUE(representative_email, website_url)
);
CREATE TABLE IF NOT EXISTS partner_users (
 id TEXT PRIMARY KEY, partner_id TEXT NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
 email TEXT NOT NULL UNIQUE, role TEXT NOT NULL DEFAULT 'partner_owner'
 CHECK(role IN ('partner_owner','partner_staff')), password_hash TEXT,
 mfa_required INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, last_login_at TEXT
);
CREATE TABLE IF NOT EXISTS partner_reviews (
 id TEXT PRIMARY KEY, partner_id TEXT NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
 reviewer_email TEXT NOT NULL, reviewer_org TEXT NOT NULL, reviewer_role TEXT NOT NULL,
 decision TEXT NOT NULL CHECK(decision IN ('pending','needs_information','approved','rejected','suspended')),
 scope_json TEXT NOT NULL DEFAULT '{}', reference_number TEXT, notes TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS partner_documents (
 id TEXT PRIMARY KEY, partner_id TEXT NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
 document_type TEXT NOT NULL, object_key TEXT NOT NULL UNIQUE, sha256 TEXT NOT NULL,
 uploaded_by TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'submitted'
 CHECK(status IN ('submitted','under_review','accepted','rejected','expired')),
 expires_at TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS partner_audit_log (
 id TEXT PRIMARY KEY, actor_email TEXT NOT NULL, actor_org TEXT, actor_role TEXT NOT NULL,
 partner_id TEXT, action TEXT NOT NULL, resource_type TEXT NOT NULL, resource_id TEXT,
 metadata_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS partner_sessions (
 id TEXT PRIMARY KEY, partner_user_id TEXT NOT NULL REFERENCES partner_users(id) ON DELETE CASCADE,
 token_hash TEXT NOT NULL UNIQUE, expires_at TEXT NOT NULL, created_at TEXT NOT NULL, revoked_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_partners_status ON partners(status);
CREATE INDEX IF NOT EXISTS idx_partner_users_partner ON partner_users(partner_id);
CREATE INDEX IF NOT EXISTS idx_partner_reviews_partner ON partner_reviews(partner_id,created_at);
CREATE INDEX IF NOT EXISTS idx_partner_documents_partner ON partner_documents(partner_id,status);
CREATE INDEX IF NOT EXISTS idx_partner_audit_partner ON partner_audit_log(partner_id,created_at);
CREATE INDEX IF NOT EXISTS idx_partner_sessions_user ON partner_sessions(partner_user_id,expires_at);
