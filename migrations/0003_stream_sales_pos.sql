-- STREAM SALES POS invoice foundation (schema only; no live tax submission).
-- Tenant ownership must be derived from the authenticated server session, never request body.
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS sales_parties (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  party_type TEXT NOT NULL CHECK (party_type IN ('customer','supplier','both')),
  display_name TEXT NOT NULL,
  tax_registration_number TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sales_parties_tenant ON sales_parties(tenant_id, display_name);

CREATE TABLE IF NOT EXISTS sales_documents (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  document_number TEXT NOT NULL,
  document_type TEXT NOT NULL CHECK (document_type IN ('sale','purchase','sales_return','purchase_return')),
  document_status TEXT NOT NULL DEFAULT 'draft'
    CHECK (document_status IN ('draft','issued_internal','submitted_to_eta','accepted_by_eta','rejected_by_eta','cancelled','refunded')),
  party_id TEXT,
  currency TEXT NOT NULL DEFAULT 'EGP',
  subtotal_minor INTEGER NOT NULL DEFAULT 0 CHECK (subtotal_minor >= 0),
  discount_minor INTEGER NOT NULL DEFAULT 0 CHECK (discount_minor >= 0),
  tax_minor INTEGER NOT NULL DEFAULT 0 CHECK (tax_minor >= 0),
  total_minor INTEGER NOT NULL DEFAULT 0 CHECK (total_minor >= 0),
  idempotency_key TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(tenant_id, document_number),
  UNIQUE(tenant_id, idempotency_key),
  FOREIGN KEY (party_id) REFERENCES sales_parties(id)
);
CREATE INDEX IF NOT EXISTS idx_sales_documents_tenant_date ON sales_documents(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_documents_tenant_status ON sales_documents(tenant_id, document_status);

CREATE TABLE IF NOT EXISTS sales_document_lines (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES sales_documents(id),
  line_number INTEGER NOT NULL,
  item_code TEXT,
  description TEXT NOT NULL,
  quantity_milli INTEGER NOT NULL CHECK (quantity_milli > 0),
  unit_price_minor INTEGER NOT NULL CHECK (unit_price_minor >= 0),
  discount_minor INTEGER NOT NULL DEFAULT 0 CHECK (discount_minor >= 0),
  tax_minor INTEGER NOT NULL DEFAULT 0 CHECK (tax_minor >= 0),
  line_total_minor INTEGER NOT NULL CHECK (line_total_minor >= 0),
  UNIQUE(document_id, line_number)
);
CREATE INDEX IF NOT EXISTS idx_sales_lines_document ON sales_document_lines(document_id, line_number);

CREATE TABLE IF NOT EXISTS sales_document_events (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  document_id TEXT NOT NULL REFERENCES sales_documents(id),
  event_type TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  event_data_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sales_doc_events_tenant ON sales_document_events(tenant_id, document_id, created_at);

-- Inventory writes will be posted only by a future authenticated, transactional API.
CREATE TABLE IF NOT EXISTS inventory_movements (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  item_code TEXT NOT NULL,
  source_document_id TEXT NOT NULL REFERENCES sales_documents(id),
  movement_type TEXT NOT NULL CHECK (movement_type IN ('purchase_in','sale_out','sale_return_in','purchase_return_out','adjustment')),
  quantity_milli INTEGER NOT NULL CHECK (quantity_milli <> 0),
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_inventory_tenant_item ON inventory_movements(tenant_id, item_code, created_at);
