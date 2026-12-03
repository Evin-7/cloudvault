# CloudVault interview guide

Use this as a guide to the code you can open and explain. CloudVault is an independent portfolio project; do not describe it as a production system you built for an employer. The implementation paths below are repository-relative.

## Five-minute presentation

**0:00–0:45 — Problem.** Teams need to find and govern business documents without mixing files across organizations. CloudVault separates file bytes from searchable metadata and gives every organization a scoped workspace.

**0:45–1:30 — Architecture.** The React/TypeScript client calls versioned Quarkus REST endpoints through Nginx. PostgreSQL stores users, metadata, versions, audit and lifecycle state. SeaweedFS supplies a local S3-compatible endpoint; AWS SDK v2 supports private AWS S3 in production. Flyway owns schema evolution.

**1:30–2:20 — Security.** Passwords use BCrypt. Access tokens last 15 minutes, while HttpOnly refresh tokens are stored hashed and rotated. Backend resource annotations enforce roles. Services scope every document/folder query by organization. Login attempts are throttled by a hashed identifier and at the Nginx edge.

**2:20–3:20 — Document lifecycle.** Upload checks size, extension and signatures, computes SHA-256, writes a generated key to object storage, then commits metadata/version rows. If metadata fails, the API tries to remove the orphan object. Documents can be versioned, logically archived, restored, trashed, protected by legal hold, and permanently removed only by admins through a deletion queue.

**3:20–4:10 — Frontend.** The interface provides a data-driven dashboard, searchable document list, folder explorer, details/versions, archive/trash, notifications, user/retention/audit administration, and responsive light/dark layouts. TanStack Query handles server state; Zustand holds the short-lived in-memory auth session.

**4:10–5:00 — Trade-offs and next step.** This is a demonstrator: no malware scanner, extracted file-content search, email invitations, or AWS cold-tier restore workflow. A production next step is a dedicated scanning pipeline and durable cloud edge controls, then tier-aware lifecycle transitions with asynchronous restore. I chose to state those limits instead of pretending local logical archive equals Glacier.

## Technical walkthrough

1. Start Compose and sign in with the local seed account.
2. Create a nested folder and upload a small PDF. Explain the request flow in `DocumentResource.upload`, `UploadValidator.inspect`, and `DocumentService.saveUpload`.
3. Open the document, download/preview it, add tags/description, and search. Explain generated metadata indexing and why file bytes are not full-text indexed.
4. Upload a new version, inspect version metadata, and restore an older version. Explain the object copy plus new version semantics.
5. Archive and restore, then move to trash and restore. Set legal hold and verify purge is refused until hold is removed.
6. Sign in as a Viewer and demonstrate backend write denial rather than relying on hidden UI controls.
7. Open audit trail and explain append-only rows; show notifications and dashboard numbers from current database records.

## Questions and answers (45)

### Java and Quarkus

1. **Why Java?** The project demonstrates a strongly typed JVM backend with mature database, security, and cloud SDK support. Java 21 features and ecosystem fit the target role; see `api/pom.xml`.
2. **Why Quarkus rather than Spring Boot?** Quarkus offers CDI, REST, Hibernate ORM, JWT, health, OpenAPI, scheduling, and dev services as focused extensions. Spring Boot is also a sound choice; this repo uses Quarkus because it is the project's target stack.
3. **What does CDI do?** It creates and injects application services such as `AuthService`, `DocumentService`, and `AuditService`, separating their lifetimes and responsibilities.
4. **Where is business logic?** In services such as `DocumentService` and `AuthService`; resource classes bind HTTP contracts and delegate.
5. **What is a Java record used for here?** Request/response DTOs such as `RegisterRequest`, `DocumentView`, and `PageResponse` are compact immutable data carriers.
6. **Why not expose ORM entities?** DTOs keep API contracts independent of persistence mappings and avoid leaking lazy relations or internal fields.
7. **How are errors handled?** `ApiExceptionMapper` maps known web/validation failures to stable JSON and returns a generic server error for unexpected exceptions.
8. **What does `@Transactional` protect?** It groups related metadata, audit, notification, and refresh-token changes in a database transaction; it cannot include an S3 request in the same atomic transaction.
9. **How does Quarkus dev services help?** The test profile provisions PostgreSQL through a container when no JDBC URL is configured. It reduces test setup but requires Docker; see `application.properties`.
10. **Why use Quarkus Scheduler?** Retention actions and cleanup/retry work run as scheduled service methods rather than blocking user requests; see `RetentionScheduler` and `ObjectDeletionWorker`.

### Java fundamentals

11. **Interface vs abstract class?** `ObjectStorage` is a capability contract that can be implemented for S3-compatible providers; an abstract class would couple implementations to shared state and inheritance.
12. **Where are streams useful?** Services map entity results to DTOs or normalize tags; streams make collection transformations clear but should not hide complex transactional logic.
13. **How are checked failures handled at the storage edge?** Storage exceptions become safe API errors; download streaming converts provider errors to `IOException` without returning provider internals.
14. **Why `UUID` identifiers?** They are hard to enumerate and can be generated by application nodes, while authorization still relies on tenant checks rather than ID secrecy.
15. **Why `Instant` timestamps?** UTC instants avoid server-local timezone ambiguity and are stored as PostgreSQL `timestamptz`.

### Persistence and database

16. **Why PostgreSQL?** It provides transactions, constraints, indexing, JSON-friendly ecosystem support, and `tsvector` full-text search for metadata.
17. **What is Panache?** Quarkus's active-record/repository convenience layer over Hibernate ORM; entities and focused repository types reduce boilerplate.
18. **Where does schema change come from?** Flyway migrations in `api/src/main/resources/db/migration`; Hibernate validates rather than silently creating production schema.
19. **Why GIN?** `documents.search_vector` uses a GIN index to accelerate tokenized metadata search.
20. **Is document content indexed?** No. Search covers names, descriptions, and tags only; extracting Office/PDF text requires a separate hardened ingestion pipeline.
21. **How does tenant isolation work?** Signed organization claims feed actor context, and services filter by that organization ID. Random UUIDs alone are not authorization.
22. **How is storage quota checked?** `DocumentService.ensureStorageCapacity` locks the workspace settings row and sums version bytes inside the transaction to serialize concurrent additions.
23. **Why include versions in usage?** Each version is a distinct S3 object, so physical storage usage includes all retained versions.
24. **How is the audit log protected?** A database trigger rejects ordinary updates/deletes, and API endpoints expose only read/export paths.
25. **What is optimistic locking?** A version column can detect concurrent edits; this implementation uses transactions and checks, but most entities do not yet add an `@Version` field—this remains a future hardening option.

### Authentication and security

26. **Why JWTs?** Short-lived signed access tokens make API auth stateless between refreshes. They are signed using an RSA private key and verified by the public key.
27. **How does refresh rotation work?** The server stores only a digest, revokes the presented token, creates another in the same family, and revokes a family if an already-revoked token is reused (`AuthService.rotate`).
28. **Why HttpOnly cookie?** Client JavaScript cannot read the refresh credential. Access JWT is held in memory only; SameSite and Secure reduce cross-site risk.
29. **What happens after user deactivation?** Refresh/login fail immediately, while an already-issued JWT may continue until its 15-minute expiry.
30. **How are roles enforced?** `@RolesAllowed` on API methods and user role groups in JWT; UI restrictions improve navigation but are not the security boundary.
31. **How is login throttled?** A transactionally updated PostgreSQL bucket uses a SHA-256 email identifier; Nginx applies a second per-IP threshold. Production still needs a managed edge/WAF rule.
32. **Why not log failed login email?** `AuditService.failedLogin` records a generic unauthenticated actor. The limiter stores a hash, minimizing raw identifier retention.
33. **What is CSRF protection here?** API access uses a bearer token and the refresh cookie is HttpOnly/SameSite=Lax with exact CORS origins. A cross-site deployment needs an explicit CSRF-token design.
34. **How does upload validation help?** It limits bytes, checks extension/signature agreement, validates Office ZIP structure, sanitizes names, and computes a checksum. This is not antivirus scanning.
35. **What is still missing for production security?** Malware scanning/CDR, deployment secrets/rotation, managed edge policy, security monitoring, formal privacy review, and tested backup/restore procedures.

### S3, lifecycle, and consistency

36. **Why store files outside PostgreSQL?** Object storage is economical for large bytes and supports S3 lifecycle/scale separately; relational metadata remains searchable/transactional.
37. **Why use an S3-compatible local service?** It exercises the same AWS SDK S3 interface without an AWS account. SeaweedFS is the local emulator because the historical MinIO container image was unavailable from its public registries during verification. This does not test AWS IAM or Glacier behavior.
38. **What is a presigned URL?** A time-limited signed URL grants a specific object operation without making the bucket public; here downloads expire after five minutes.
39. **How is upload consistency handled?** Object put occurs first, DB commit second; failed metadata saves trigger a compensating delete. Delete workflows use an idempotent retry queue.
40. **Is archive equivalent to Glacier?** No. Archive is a logical status in the database; an actual AWS transition plus restore state machine is not implemented.
41. **Why queue object deletion?** External deletes can fail transiently after DB lifecycle work, so the queue retries without losing the object key.
42. **How are duplicate files detected?** The API computes SHA-256 and checks non-trashed documents within the workspace before metadata save.
43. **What if a storage request succeeds but the API crashes before DB commit?** The object can be orphaned; compensation handles normal exceptions, but a periodic S3 inventory/reconciliation process is a production improvement.

### Frontend, testing, and delivery

44. **Why React Query and Zustand?** TanStack Query owns server cache/loading/error states; Zustand holds a small ephemeral auth session. There is no second global server-data store.
45. **How do you test tenant isolation?** REST Assured registers two independent organizations, creates a folder in one, and verifies the second cannot list or rename it. See `AuthFlowTest`.

## File map

- Auth: `api/src/main/java/dev/cloudvault/service/AuthService.java`, `resource/AuthResource.java`, `service/CurrentActor.java`.
- Upload/lifecycle: `resource/DocumentResource.java`, `service/DocumentService.java`, `storage/UploadValidator.java`.
- S3: `storage/ObjectStorage.java`, `storage/S3ObjectStorage.java`.
- Audit/retention: `service/AuditService.java`, `service/RetentionService.java`, `scheduler/RetentionScheduler.java`.
- UI: `web/src/App.tsx`, `web/src/api.ts`, `web/src/auth.ts`, `web/src/index.css`.
- Operations: `docker-compose.yml`, `api/Dockerfile`, `web/Dockerfile`, `.github/workflows/ci.yml`.
