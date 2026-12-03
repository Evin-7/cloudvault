# CloudVault

CloudVault is a portfolio project for secure team document storage, retrieval, and lifecycle management. The application uses Java 21 and Quarkus for the API, PostgreSQL for metadata, private S3-compatible object storage for file bytes, and a responsive React/TypeScript frontend.

> This is a demonstrator, not a certified compliance archive. The limitations in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) and [Security](docs/SECURITY.md) are part of the deliverable.

## What it does

- Creates an organization and administrator, then supports ADMIN, MANAGER, EMPLOYEE, and VIEWER roles.
- Uses short-lived signed JWT access tokens and hashed, HttpOnly refresh tokens with rotation and reuse-family revocation.
- Stores document bytes in a bucket-restricted SeaweedFS S3 API locally or AWS S3 in production; PostgreSQL stores organization-scoped metadata and versions.
- Validates file extension and signatures, limits files to 25 MB, computes SHA-256, rejects duplicates, and compensates failed metadata writes.
- Organizes documents with nested folders, tags, categories, descriptions, search, filters, sorting, paging, favorites, and versions.
- Supports logical archive, trash, restore, legal hold, retention policies, audit history, notifications, and administrator-controlled permanent deletion with a retry queue.
- Provides a data-backed dashboard, searchable admin pages, light/dark themes, and responsive navigation.

## Screenshots

Screenshots of the running application belong in [`docs/screenshots/`](docs/screenshots/). They are captured during final browser verification; no mock dashboard images are presented as live results.

## Architecture

```mermaid
flowchart LR
  B[Browser: React + TypeScript] -->|HTTPS same-origin /api| V[Vercel static app + external rewrite]
  V -->|REST + JWT, 25 MB upload path| R[Render Quarkus REST API]
  R -->|Hibernate ORM + Flyway over TLS| N[(Neon PostgreSQL)]
  R -->|AWS SDK v2, private bucket| S[(AWS S3)]
  R --> H[Health, OpenAPI, scheduled retention and deletion workers]
  subgraph Local development
    L[Browser] -->|/api| X[Nginx]
    X --> Q[Quarkus REST API]
    Q --> P[(PostgreSQL)]
    Q --> W[(SeaweedFS S3 API)]
  end
```

The hosted UI keeps API calls same-origin through Vercel's external rewrite. That preserves the existing HttpOnly `SameSite=Lax` refresh cookie and sends file uploads directly through the proxy rather than a Vercel function. Local development continues to use Nginx, PostgreSQL and SeaweedFS. The API is layered into resources, services, Panache entities/repositories, DTOs, storage adapters, and exception mapping. See [Architecture](docs/ARCHITECTURE.md), [Database](docs/DATABASE.md), and [API](docs/API.md).

## Run locally

### Requirements

- Java 21 for local Maven development (Docker builds use Eclipse Temurin 21).
- Node.js 20 or newer and npm.
- Docker Compose with a running Docker-compatible daemon. Colima works on Apple Silicon.

### Full Docker stack

```bash
./scripts/dev-setup.sh
docker compose up --build -d
docker compose ps
```

The setup script creates a local-only `.env`, a bucket-scoped local S3 identity file, and an RSA JWT keypair under `api/jwt/`. These secret files are ignored by Git. The script prints the demo email but intentionally does not print generated credentials; retrieve the demo password locally with `grep '^DEMO_ADMIN_PASSWORD=' .env`.

- Frontend: <http://localhost:8081>
- API: <http://localhost:8080/api/v1>
- Swagger UI: <http://localhost:8080/q/swagger-ui> (development/test only)
- Readiness: <http://localhost:8080/q/health/ready>
- Local S3-compatible endpoint: `http://localhost:8333` (loopback only; no admin UI is exposed)

The browser talks to the API through Nginx at `/api`; the API service port is bound to loopback for local inspection. The demo seed runs only with `QUARKUS_PROFILE=dev`.

The requested MinIO image could not be pulled from Docker Hub or Quay during verification. The local-only emulator is therefore pinned to the current SeaweedFS release, with a bucket-scoped credential and the same AWS SDK S3 interface. The API still accepts MinIO endpoints through `STORAGE_PROVIDER=minio`; production documentation uses AWS S3.

Stop without deleting persistent data:

```bash
docker compose down
```

Remove development data only when intentionally resetting the project:

```bash
docker compose down -v
```

### Separate frontend/API development

Start Postgres and the local S3-compatible service first with Compose, then run the Quarkus API and Vite frontend in separate terminals:

```bash
docker compose up -d postgres seaweedfs
./scripts/run-api.sh
./scripts/run-web.sh
```

## Configuration

`.env.example` lists the local variables. It contains placeholders, not usable credentials. Production configuration is documented in [Deployment](docs/DEPLOYMENT.md) and [AWS S3](docs/AWS_SETUP.md). Production must set `REFRESH_COOKIE_SECURE=true`, use a strong database password, supply JWT keys through a secrets manager, and use an AWS IAM role or narrowly scoped credentials. Never commit `.env`, private JWT keys, uploaded files, or database dumps.

## API

All application APIs are versioned under `/api/v1`. Swagger/OpenAPI is available in development. Endpoints, permissions, request examples, and errors are in [API.md](docs/API.md).

## Tests and checks

```bash
cd web
npm ci
npm run typecheck
npm run lint
npm test
npm run build
```

```bash
cd api
./mvnw -B -ntp test
```

The API integration tests use Quarkus Dev Services for PostgreSQL and therefore require Docker. On Colima, set `DOCKER_HOST` from `docker context inspect colima` and `TESTCONTAINERS_RYUK_DISABLED=true` for the test command if Ryuk cannot reach the host callback port. Full test results are recorded in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) after execution.

Playwright browser checks use `cd web && npm run e2e`; full-stack container smoke checks require the Compose services to be running.

## Security and design decisions

- Private object storage, opaque organization-scoped keys, tenant filters on data operations, and backend role checks.
- In the browser, the short-lived access token stays in memory; the refresh token is HttpOnly, SameSite=Lax, and Secure in production. There is no localStorage token persistence.
- Login throttling uses hashed email identifiers in PostgreSQL, plus an IP limit at the Nginx login route. The account-level throttle can temporarily block a targeted email; an edge limiter is still required for public production ingress.
- Local archiving changes lifecycle state in PostgreSQL and keeps bytes in S3-compatible storage. It does not claim to transition objects to a cold tier.
- Search indexes document name, description, and tags only. It does not extract or index file contents.

See [Security](docs/SECURITY.md) and [Testing](docs/TESTING.md) for caveats and verification scope.

## Interview preparation

[The interview guide](docs/INTERVIEW_GUIDE.md) explains the actual implementation, design trade-offs, 40+ questions, and a five-minute walkthrough. Present CloudVault as a personal portfolio project, not prior production employment.

## Known limitations

- No antivirus/malware scanning, OCR, or full-text extraction from documents.
- Notifications are in-app; no outbound email delivery is configured.
- User creation assigns a temporary password; there is no email invite workflow.
- Archive and retention are logical lifecycle features. AWS Glacier/storage-class transition and asynchronous restore workflows are not implemented.
- Authentication throttling needs a production edge/WAF policy and monitoring; the database email bucket is an additional defense, not a substitute.
- Do not use the generated demo credentials or local JWT keys in production.

The status checklist is the source of truth for anything not yet verified.
