ALTER TABLE document_versions
  ADD COLUMN name VARCHAR(240) NOT NULL DEFAULT 'Document',
  ADD COLUMN content_type VARCHAR(120) NOT NULL DEFAULT 'application/octet-stream';
