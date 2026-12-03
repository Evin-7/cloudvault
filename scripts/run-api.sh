#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root/api"
[[ -f ../.env ]] || { printf 'Run scripts/dev-setup.sh first.\n' >&2; exit 1; }
set -a
source ../.env
set +a
export DB_URL="${DB_URL:-jdbc:postgresql://localhost:5432/${POSTGRES_DB}}"
export DB_USER="${DB_USER:-${POSTGRES_USER}}"
export DB_PASSWORD="${DB_PASSWORD:-${POSTGRES_PASSWORD}}"
export S3_ENDPOINT="${S3_ENDPOINT:-http://localhost:8333}"
export STORAGE_PROVIDER="${STORAGE_PROVIDER:-seaweedfs}"
export S3_ACCESS_KEY="${S3_ACCESS_KEY}"
export S3_SECRET_KEY="${S3_SECRET_KEY}"
export S3_BUCKET="${S3_BUCKET}"
export DEMO_SEED_ENABLED=true
export QUARKUS_PROFILE=dev
export DEMO_ADMIN_EMAIL="${DEMO_ADMIN_EMAIL}"
export DEMO_ADMIN_PASSWORD="${DEMO_ADMIN_PASSWORD}"
export JWT_PRIVATE_KEY_LOCATION="file://${root}/api/jwt/private.pem"
export JWT_PUBLIC_KEY_LOCATION="file://${root}/api/jwt/public.pem"
export CORS_ORIGINS=http://localhost:5173
exec ./mvnw -B quarkus:dev
