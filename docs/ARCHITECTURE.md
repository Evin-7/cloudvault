# Architecture

## Runtime boundaries

```mermaid
flowchart TB
  subgraph Client
    UI[React 19 + TypeScript]
    State[Zustand auth state + TanStack Query]
  end
  UI --> State
  UI -->|HTTPS /api/v1, Bearer access token, refresh cookie| Vercel[Vercel static hosting + external rewrite]
  Vercel -->|same-origin proxy path, including upload body| Render[Render Docker service]
  Render --> API[Quarkus REST]
  API --> Resource[Resource layer: auth, documents, folders, users, settings]
  Resource --> Service[Transactional services]
  Service --> Repo[Panache + EntityManager]
  Repo --> DB[(Neon PostgreSQL over TLS)]
  Service --> Storage[ObjectStorage abstraction]
  Storage --> S3[AWS SDK v2 S3Client / S3Presigner]
  S3 --> Store[(Private AWS S3 in production)]
  Scheduler[Quarkus Scheduler] --> Service
  subgraph Local development
    Browser[Browser] -->|/api/v1| Nginx[Nginx]
    Nginx --> LocalAPI[Quarkus REST]
    LocalAPI --> LocalDB[(PostgreSQL)]
    LocalAPI --> LocalStore[(SeaweedFS S3 API)]
  end
```

## Backend layers

- **Resource** (`api/src/main/java/dev/cloudvault/resource`): HTTP paths, DTO binding, role annotations, status codes, and streaming responses.
- **Service** (`service`): transactions, organization checks, lifecycle rules, audit events, quotas, and notifications.
- **Entity/repository** (`entity`, `repository`): Panache entities and a focused deletion-queue record. API resources return DTOs rather than ORM entities.
- **Storage** (`storage`): `ObjectStorage` separates document workflows from S3 calls. `S3ObjectStorage` uses AWS SDK v2 for SeaweedFS, MinIO, or AWS S3 endpoints.
- **Exception** (`exception`): centralized JSON error mapping without stack traces or secrets in client responses.
- **Scheduler** (`scheduler` and scheduled service methods): retention processing, login-limit cleanup, and idempotent object-deletion retries.

The database is authoritative for organization ownership and document metadata. Object keys include an organization UUID and random document/version material; users never choose the object key.

## Request lifecycle

1. In production, the browser calls a same-origin `/api` URL on Vercel, which rewrites the request to Render. This keeps refresh cookies first-party and avoids routing file bodies through serverless functions. Locally, Nginx forwards the same API path and enforces an IP threshold on login.
2. Quarkus verifies the access JWT issuer/signature/expiry. `CurrentActor` reads signed UUID identity claims and reloads active user/workspace records.
3. A resource validates the request and calls a service that scopes reads and writes to the actor's organization.
4. Metadata operations run in Hibernate/JTA transactions; storage operations are explicit and use compensating cleanup or a deletion queue where a cross-system transaction is impossible.
5. Audit and in-app notification rows are committed with the business operation.

## File upload consistency

There is no distributed transaction between PostgreSQL and S3. The upload resource validates a bounded temporary file, writes a randomly keyed private object, and then creates metadata/version rows in a database transaction. If metadata persistence fails, it attempts to delete the uploaded object. Cleanup failure is logged for operations review. Permanent deletion removes metadata while recording object keys in a retry queue, then deletes objects asynchronously/idempotently. Production deployments should alert on repeated queue failures.

## Scaling and trade-offs

- Quarkus REST + blocking JDBC is intentionally simple for this small portfolio workload. File bytes stream from object storage; API nodes do not persist uploaded content.
- JWT access tokens avoid a database lookup on every API request, but deactivated users can retain access until their 15-minute token expires. Refresh is blocked after the account is inactive.
- The browser keeps access tokens in memory for a smaller exposure window; refresh rotation uses an HttpOnly cookie. SameSite and the same-origin production route reduce cross-site exposure. If the frontend and API are split across sites in the future, add an explicit CSRF token strategy before changing the cookie to `SameSite=None`.
- PostgreSQL serializes storage-quota checks per workspace. This avoids simultaneous uploads exceeding the configured quota without introducing a distributed lock service.
- Login throttle rows store SHA-256 email identifiers, not raw emails. Nginx applies a second per-IP threshold. Production still needs a managed edge/WAF policy, logging/alerting, and trusted proxy configuration.
- Local SeaweedFS is an S3-compatible single-node development service, not a substitute for production IAM, lifecycle tiering, replication, or disaster-recovery configuration. The local image is pinned to a release; it is selected because MinIO's historical public image could not be pulled during project verification.
