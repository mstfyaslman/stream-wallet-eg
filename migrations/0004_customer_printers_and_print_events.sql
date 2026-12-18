-- Customer printer registry and receipt/invoice print audit foundation.
-- Records are tenant-scoped. Tenant identity must come from the authenticated server session.
-- This schema alone does not create cloud sync or prove that a physical printer completed a job.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS customer_printers (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  customer_id TEXT,
  customer_label TEXT NOT NULL,
  display_name TEXT NOT NULL,
  manufacturer TEXT,
  model TEXT,
  serial_number TEXT,
  connection_type TEXT NOT NULL
    CHECK (connection_type IN ('usb','wifi','lan','bluetooth','network','other')),
  paper_width TEXT NOT NULL DEFAULT 'a4'
    CHECK (paper_width IN ('a4','80','58')),
  location_label TEXT,
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0,1)),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (customer_id) REFERENCES sales_parties(id)
);

CREATE INDEX IF NOT EXISTS idx_customer_printers_tenant_customer
  ON customer_printers(tenant_id, customer_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_customer_printers_tenant_default
  ON customer_printers(tenant_id, is_default);

CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_printers_tenant_serial
  ON customer_printers(tenant_id, serial_number)
  WHERE serial_number IS NOT NULL AND serial_number <> '';

CREATE TABLE IF NOT EXISTS sales_print_events (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  document_id TEXT NOT NULL REFERENCES sales_documents(id),
  printer_id TEXT REFERENCES customer_printers(id),
  printer_label_snapshot TEXT NOT NULL,
  connection_type TEXT NOT NULL
    CHECK (connection_type IN ('usb','wifi','lan','bluetooth','network','other','unknown')),
  paper_width TEXT NOT NULL CHECK (paper_width IN ('a4','80','58')),
  event_status TEXT NOT NULL
    CHECK (event_status IN ('print_dialog_opened','print_dialog_closed','print_unavailable','failed','confirmed_by_operator')),
  device_label TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_sales_print_events_tenant_doc
  ON sales_print_events(tenant_id, document_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_print_events_tenant_printer
  ON sales_print_events(tenant_id, printer_id, created_at DESC);
