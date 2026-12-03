# Testing and verification

## Automated checks

Frontend:

```bash
cd web
npm ci
npm run typecheck
npm run lint
npm test
npm run build
npm run e2e
```

Backend:

```bash
cd api
./mvnw -B -ntp test
```

Quarkus test profile uses a temporary PostgreSQL database through Dev Services/Testcontainers and applies all Flyway migrations. It requires a reachable Docker daemon. Local Ryuk workarounds are environment-specific; do not disable cleanup globally unless the daemon requires it.

## Test inventory

- Frontend Vitest + Testing Library: format/initials helpers, unauthenticated protected-route redirect, and login error rendering.
- API REST Assured: organization registration, unsigned access denial, JWT access and current user, refresh rotation/reuse rejection, generic invalid login, rate-limit threshold, tenant-isolated folders, and Viewer write denial.
- E2E Playwright: authenticated desktop and mobile dashboard, responsive overflow check at 390 × 844, document upload, image preview, byte-for-byte content download, version 2 upload, archive/restore, trash/restore/purge, and browser page-error check against the running Compose stack.

The local browser stack currently uses SeaweedFS 4.56 as a pinned, single-node S3-compatible endpoint. The API's `S3ObjectStorage` adapter also accepts MinIO; MinIO is not used in the verified Compose path because the configured public container image could not be pulled from Docker Hub or Quay. CI creates a disposable RSA keypair for JWT tests; no signing keys are committed.

## End-to-end workflow

After the container stack passes readiness, use the Playwright test to sign in with the generated dev account, create a folder, upload a generated PNG, verify its preview and downloaded bytes, upload a second version, exercise archive/restore and trash/restore/purge, then remove the test folder. The workflow captures real dashboard screenshots at desktop and mobile widths before creating test records. It uses generated temporary content rather than private documents. If a browser workflow cannot run, mark it blocked/untested instead of inferring success from API unit tests.

## Result recording

The current results and environment-specific blockers are recorded in `IMPLEMENTATION_STATUS.md`. Browser screenshots in `docs/screenshots/` are captured from the running Compose application (light theme) at 1280 px desktop and 390 px mobile widths. A build pass does not establish runtime correctness.
