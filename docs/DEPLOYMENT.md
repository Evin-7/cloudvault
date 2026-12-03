# Deployment

## Local Compose deployment

1. Install Docker Compose and start the daemon (Colima on Apple Silicon is supported).
2. Run `./scripts/dev-setup.sh` once to create ignored local credentials and RSA JWT keys.
3. Run `docker compose up --build -d --wait`. Compose waits for PostgreSQL, then starts SeaweedFS before the API. The API readiness check probes the private S3 bucket, and the web service waits for API readiness.
4. Visit `http://localhost:8081`. Use `admin@cloudvault.local`; retrieve the generated password from the ignored `.env` file on the local machine.

`docker compose down` stops containers but preserves named volumes. `docker compose down -v` irreversibly deletes the local Postgres and SeaweedFS data.

## Production environment

The repository does not create paid cloud resources or deploy itself. Run the API behind a TLS reverse proxy and avoid exposing its port publicly. Build images from the committed Dockerfiles and inject these environment variables through the platform's secret manager:

- `QUARKUS_PROFILE=prod`
- `DB_URL`, `DB_USER`, `DB_PASSWORD`
- `JWT_PRIVATE_KEY_LOCATION`, `JWT_PUBLIC_KEY_LOCATION` (mounted secret files)
- `STORAGE_PROVIDER=s3`, `S3_REGION`, `S3_BUCKET`; use the AWS SDK default credential chain/IAM role where possible
- optional `S3_ENDPOINT` for an S3-compatible provider, never public by default
- `REFRESH_COOKIE_SECURE=true`, `CORS_ORIGINS` set to exact trusted origins
- `JSON_LOGS=true`, `DB_POOL_SIZE`, `MAX_FILE_SIZE`

The production profile uses schema validation and migrations at startup. Provision the S3 bucket, encryption, IAM, lifecycle policy, backups, and TLS externally. Do not point a production application at the seeded development account or development JWT keys.

## Health, readiness, and resource sizing

- Quarkus health base: `/q`; readiness includes PostgreSQL and private object storage.
- Compose waits for database readiness and starts SeaweedFS before the API. The API's readiness probe checks both PostgreSQL and the private object-storage bucket, and the web service waits for API readiness. This avoids hardcoding a SeaweedFS internal endpoint into the app's readiness contract. The one-node S3-compatible emulator is local development infrastructure only.
- Containers have conservative memory caps intended for a small ARM64 development machine. Increase API/Postgres memory for production according to measured load, JVM GC, and pool sizing.
- Nginx proxies API and health routes and serves static frontend assets. API ingress should only be reachable from Nginx.

## Rollback

Use immutable image tags and revert to a known API/frontend image pair. Flyway migrations are forward-only in this project; back up PostgreSQL and test schema compatibility before production upgrades. Object deletion is asynchronous and retryable, but backups/retention are operational responsibilities.
