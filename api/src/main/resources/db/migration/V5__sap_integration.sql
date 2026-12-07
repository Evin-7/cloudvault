CREATE TABLE sap_connections (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL UNIQUE REFERENCES organizations(id) ON DELETE CASCADE,
  mode VARCHAR(24) NOT NULL CHECK (mode IN ('DEMO', 'SAP_API_HUB', 'S4HANA')),
  endpoint VARCHAR(500),
  auth_type VARCHAR(32) NOT NULL CHECK (auth_type IN ('NONE', 'API_KEY', 'BASIC', 'OAUTH_CLIENT_CREDENTIALS')),
  credentials_ciphertext TEXT,
  connection_status VARCHAR(24) NOT NULL DEFAULT 'NOT_TESTED',
  last_tested_at TIMESTAMPTZ,
  last_error VARCHAR(240),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT sap_connection_endpoint_mode CHECK (
    (mode = 'DEMO' AND endpoint IS NULL AND auth_type = 'NONE') OR
    (mode <> 'DEMO' AND endpoint IS NOT NULL)
  )
);

CREATE TABLE sap_imports (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  document_type VARCHAR(40) NOT NULL,
  external_id VARCHAR(160) NOT NULL,
  status VARCHAR(24) NOT NULL CHECK (status IN ('IMPORTING', 'IMPORTED', 'FAILED')),
  document_id UUID REFERENCES documents(id) ON DELETE SET NULL,
  first_imported_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_synced_at TIMESTAMPTZ,
  last_error VARCHAR(240),
  CONSTRAINT uq_sap_import_external UNIQUE (organization_id, document_type, external_id)
);
CREATE INDEX ix_sap_imports_org_status ON sap_imports(organization_id, status);

CREATE TABLE sap_sync_runs (
  id UUID PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  document_type VARCHAR(40) NOT NULL,
  external_id VARCHAR(160),
  display_name VARCHAR(240),
  status VARCHAR(24) NOT NULL CHECK (status IN ('RUNNING', 'IMPORTED', 'SKIPPED', 'FAILED')),
  cloudvault_document_id UUID REFERENCES documents(id) ON DELETE SET NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  error_message VARCHAR(240)
);
CREATE INDEX ix_sap_sync_runs_org_date ON sap_sync_runs(organization_id, started_at DESC);
