# Database design

PostgreSQL schema changes are versioned with Flyway in `api/src/main/resources/db/migration`. Hibernate is configured to validate the schema, not generate it. UUID primary keys, foreign keys, checks, uniqueness constraints, and indexes are created by migrations.

```mermaid
erDiagram
  ORGANIZATIONS ||--o{ USERS : contains
  ORGANIZATIONS ||--o{ FOLDERS : owns
  FOLDERS o|--o{ FOLDERS : parent
  ORGANIZATIONS ||--o{ DOCUMENTS : owns
  USERS ||--o{ DOCUMENTS : uploads
  FOLDERS o|--o{ DOCUMENTS : groups
  CATEGORIES ||--o{ DOCUMENTS : classifies
  DOCUMENTS ||--|{ DOCUMENT_VERSIONS : versions
  USERS ||--o{ DOCUMENT_VERSIONS : creates
  DOCUMENTS ||--o{ DOCUMENT_TAGS : tagged
  ORGANIZATIONS ||--o{ AUDIT_LOGS : records
  USERS o|--o{ AUDIT_LOGS : acts
  USERS ||--o{ REFRESH_TOKENS : owns
  USERS ||--o{ NOTIFICATIONS : receives
  ORGANIZATIONS ||--o{ RETENTION_POLICIES : configures
  DOCUMENTS ||--o{ DOCUMENT_ARCHIVE_HISTORY : tracks
  ORGANIZATIONS ||--|| APPLICATION_SETTINGS : configures
  ORGANIZATIONS ||--o{ OBJECT_DELETION_QUEUE : cleans
```

Key tables: `organizations`, `users`, `folders`, `documents`, `document_versions`, `document_tags`, `refresh_tokens`, `audit_logs`, `notifications`, `categories`, `retention_policies`, `document_archive_history`, `application_settings`, `object_deletion_queue`, and `auth_login_limits`.

`documents.search_vector` is a generated PostgreSQL `tsvector` over name and description with a GIN index. Tags have a separate index. Organization/status/date, folder, owner, checksum, audit, unread-notification, and queue indexes support common list operations. Search does **not** search inside stored file bytes.

## Tenancy and integrity

Business tables carry an organization relationship. Service queries and resource operations pass the signed actor organization UUID to every read or mutation. Cross-workspace folder/document IDs resolve as not found. The database foreign keys preserve relational integrity; API scoping is the authorization boundary.

Audit log rows are append-only for ordinary API users, and a database trigger rejects updates/deletes. Permanent document deletion is an explicit administrator action, and legal hold prevents it. Organization-owned data is removed through ordinary foreign-key rules only when a separate administrative data-retention plan is used; there is no self-service organization purge endpoint.

## Migrations

- `V1__initial_schema.sql`: core workspace, document, audit, notification, settings, and deletion-queue schema.
- `V2__document_version_metadata.sql`: per-version filename and content type, needed for reliable version download/restore.
- `V3__login_rate_limits.sql`: hashed-identifier throttling state and expiry index.
