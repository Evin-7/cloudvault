# Implementation status

Updated: 2026-12-03 (Asia/Kolkata)

## Completed in source

- [x] Project directory created at `/Users/evin/Documents/cloudvault`; unrelated repository was not modified.
- [x] Java 21 / Quarkus 4 / Maven Wrapper API, React 19 / TypeScript / Vite UI, PostgreSQL migrations, S3 storage adapter, and Docker Compose stack.
- [x] JWT login/register/refresh/logout/change-password/current-user routes; role annotations; tenant scoping; refresh rotation/reuse revocation.
- [x] Login attempt throttle: PostgreSQL hashed email identifier plus Nginx per-IP limit. Nginx log format omits query strings and authenticated email.
- [x] Document, version, folder, category, tags, search/filter/page, favorites, lifecycle, legal hold, retention, audit, notification, settings, user-management, and dashboard code.
- [x] Upload signatures/size/SHA-256 checks, private object bucket setup, failure cleanup, quota checks, and retryable deletion queue.
- [x] Frontend entry now includes the required BrowserRouter, QueryClientProvider, and toaster. React Testing Library tests cover auth boot/redirect and login errors.
- [x] Security headers use the supported Quarkus value property; production refresh cookie is Secure; local object access uses a bucket-scoped S3 identity, and Compose mounts JWT keys as secrets.
- [x] Local storage emulator uses pinned SeaweedFS 4.56 because the configured MinIO image could not be pulled from Docker Hub or Quay; the application adapter remains S3-compatible and accepts MinIO endpoints.
- [x] Documentation authored: README, architecture, database, API, security, deployment, testing, AWS, and interview guide.

## Verification

- [x] `docker compose config --quiet` passed.
- [x] Frontend typecheck, lint, four Vitest tests, and production build passed. Build reported a 615 KB main JS chunk before the production split review.
- [x] API integration suite: 5 REST Assured tests passed against temporary PostgreSQL, including refresh reuse, throttling, tenant isolation, and Viewer permissions.
- [x] Docker image builds and Compose health checks, including migrations and SeaweedFS bucket readiness. PostgreSQL, API, and web use Compose health checks; API readiness probes the SeaweedFS-backed S3 bucket. The running local stack is healthy at the time of this report.
- [x] Real browser workflow on desktop/mobile; actual screenshots saved under `docs/screenshots/`. Mobile viewport was 390 × 844 and passed a document-width overflow assertion.
- [x] Full generated-file upload/download/preview/version/archive/trash/restore/purge workflow through the browser and local S3 service.
- [x] Secret review and final Git review completed; the public GitHub repository exists, the source is pushed, and the latest remote CI run is green.

### Results recorded 2026-12-03

- Frontend: `npm run lint`, `npm run typecheck`, `npm test` (4 tests), and `npm run build` passed. Vite reports a 615 KB minified entry chunk (191 KB gzip); chart code is a separate 439 KB chunk (124 KB gzip). This is a bundle-size warning, not a build failure.
- API: 5 REST Assured integration tests pass in GitHub Actions. The earlier local run also passed; a later repeat could not load the locally cached Quarkus Maven extension before reaching tests, so the current remote result is the final API verification.
- Browser: `npm run e2e` passed locally and in the latest GitHub Actions Compose workflow (1 end-to-end scenario). It exercised sign-in, upload and preview through SeaweedFS, exact content retrieval, a second version, archive/restore, trash/restore, permanent purge, and the mobile width assertion.
- Compose: PostgreSQL, SeaweedFS, API, and web containers all reported healthy after the latest web image rebuild.
- Visual evidence: `docs/screenshots/cloudvault-dashboard-desktop.png` and `docs/screenshots/cloudvault-dashboard-mobile.png`.
- GitHub Actions run `47097834649`: web quality checks, API integration tests, and Compose browser workflow all succeeded. CI-only permissions are applied to generated, disposable JWT/S3 test files; local private keys remain mode `0600`.
- The Maven repeat attempt on the developer machine failed while bootstrapping its cached Quarkus Maven extension (before compilation or tests). The corresponding API suite passed in the current GitHub run.

## Known limitations (not claimed complete)

- No antivirus/malware scanning, OCR, or document-content text extraction/search.
- Notifications are persistent in-app only. Email invitations and outbound email notifications are not configured.
- Archive and retention are logical lifecycle status in PostgreSQL. AWS Glacier or S3 storage-class transitions and asynchronous restoration are not implemented.
- Account-keyed login throttle can temporarily block a targeted email; production must keep a managed edge/WAF rate limit and trusted proxy configuration.
- The generated demo credentials and JWT keys are development-only. No production secrets or paid cloud services are provisioned.

## GitHub

- Public repository: [`Evin-7/cloudvault`](https://github.com/Evin-7/cloudvault).
- Published to `main`; latest validated source commit: `89b127b`.
- No production deployment was made. The local application remains available at `http://localhost:8081`.
