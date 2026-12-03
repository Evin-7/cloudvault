# Security model and limitations

## Implemented controls

- BCrypt password hashes; short-lived 15-minute signed JWTs; refresh tokens stored only as SHA-256 hashes, rotated at use, revocable, and grouped so detected reuse revokes the family.
- Refresh cookie is HttpOnly, SameSite=Lax, scoped to `/api/v1/auth`, and Secure in production. Access tokens remain in browser memory rather than localStorage.
- Backend resource role annotations enforce ADMIN, MANAGER, EMPLOYEE, and VIEWER access. Organization UUID claims are signed and database lookups re-check active user/workspace state.
- Organization-scoped data queries, parameterized Panache/native query parameters, private object storage, generated object keys, file-size and signature checks, filename sanitization, and no public bucket ACL.
- CORS uses explicit configured origins in production. Nginx sets CSP, frame/content/referrer/permissions headers; Quarkus sets API security headers.
- Login throttling stores SHA-256 identifiers rather than raw failed-login addresses and prunes old buckets. Nginx also applies a per-IP login rate limit.
- Errors sent to browsers do not include SQL, stack traces, or storage credentials. Access logs omit the authenticated email and query-string parameters.
- Audit tables are protected from ordinary mutation and application actions do not log passwords, access tokens, refresh tokens, or file content.

## Risk boundaries and trade-offs

- The email-identifier throttle allows 10 attempts, then blocks that identifier for 15 minutes. This can be abused to temporarily block sign-in for a targeted account. The Nginx per-IP threshold is a second control; production should use a managed edge/WAF limiter with trusted proxy configuration and alerting. The rate-limit table is application state, not a complete bot defense.
- The Compose API port is bound to loopback for local development; production ingress should expose only the TLS reverse proxy. The Nginx IP rate limit must be configured for the actual trusted proxy chain if the deployment sits behind another proxy.
- Public registration creates an organization and administrator. For a real multi-tenant SaaS, disable self-service registration or add verified invitations, abuse controls, and organization lifecycle management.
- The refresh cookie is same-site by default. A cross-site frontend/API domain needs a CSRF token and stricter origin design.
- JWT role changes and user deactivation take effect on fresh token issuance/refresh; an already-issued access token can remain valid for up to 15 minutes.

## File and archive limitations

- No antivirus, malware scanning, CDR, DLP, OCR, or file-content text extraction. Signature checks do not prove that a file is safe.
- PDF/image/text preview is authenticated and served with `nosniff`; office formats download. Production deployments should consider a separate isolated preview/scan service.
- Logical archive/retention leaves SeaweedFS/S3 bytes in their current class. AWS S3 lifecycle transition to Glacier and asynchronous restore state are not implemented; do not present the app as a WORM or legal-compliance archive.
- Presigned URLs are bearer capabilities valid for five minutes. They should not be logged or shared beyond the intended download.

## Secrets and operations

Local `.env` and RSA private keys are ignored. Production JWT private keys and database/S3 credentials must be injected through a secret manager. Prefer AWS workload identity/IAM roles over static access keys, grant only bucket/object operations required by the configured bucket, enable S3 encryption/versioning/lifecycle separately, and configure backups/restore tests.
