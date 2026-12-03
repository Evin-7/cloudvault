#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

sed_inplace() {
  if sed --version >/dev/null 2>&1; then sed -i "$@"; else sed -i '' "$@"; fi
}

if [[ ! -f .env ]]; then
  cp .env.example .env
  db_pass="$(openssl rand -hex 24)"
  s3_user="cv$(openssl rand -hex 9)"
  s3_pass="$(openssl rand -hex 24)"
  admin_pass="$(openssl rand -base64 24 | tr -d '\n')"
  sed_inplace "s/POSTGRES_PASSWORD=generate-with-dev-setup/POSTGRES_PASSWORD=${db_pass}/" .env
  sed_inplace "s/S3_ACCESS_KEY=cloudvault-app/S3_ACCESS_KEY=${s3_user}/" .env
  sed_inplace "s/S3_SECRET_KEY=generate-with-dev-setup/S3_SECRET_KEY=${s3_pass}/" .env
  sed_inplace "s/DEMO_ADMIN_PASSWORD=generate-with-dev-setup/DEMO_ADMIN_PASSWORD=${admin_pass}/" .env
  chmod 600 .env
  printf 'Created local .env with generated credentials. Demo login: %s\n' "$(sed -n 's/^DEMO_ADMIN_EMAIL=//p' .env)"
  printf 'Demo password is in .env (not printed).\n'
else
  printf 'Keeping existing .env.\n'
fi

if ! grep -q '^S3_ACCESS_KEY=' .env || ! grep -q '^S3_SECRET_KEY=' .env || grep -q '^S3_ACCESS_KEY=cloudvault-app$' .env || grep -q '^S3_SECRET_KEY=generate-with-dev-setup$' .env; then
  s3_user="cv$(openssl rand -hex 9)"
  s3_pass="$(openssl rand -hex 24)"
  sed_inplace '/^S3_ACCESS_KEY=/d; /^S3_SECRET_KEY=/d' .env
  printf 'S3_ACCESS_KEY=%s\nS3_SECRET_KEY=%s\n' "$s3_user" "$s3_pass" >> .env
  chmod 600 .env
  printf 'Generated a bucket-scoped S3 application identity.\n'
fi

if ! grep -q '^S3_BUCKET=' .env; then printf 'S3_BUCKET=cloudvault-documents\n' >> .env; fi
sed_inplace '/^MINIO_ROOT_USER=/d; /^MINIO_ROOT_PASSWORD=/d; /^MINIO_BUCKET=/d' .env

mkdir -p api/jwt
if [[ ! -s api/jwt/private.pem || ! -s api/jwt/public.pem ]]; then
  openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out api/jwt/private.pem >/dev/null 2>&1
  openssl rsa -pubout -in api/jwt/private.pem -out api/jwt/public.pem >/dev/null 2>&1
  chmod 600 api/jwt/private.pem
  chmod 644 api/jwt/public.pem
  printf 'Generated local JWT keypair under api/jwt (ignored by Git).\n'
fi

python3 scripts/generate-storage-config.py
printf 'Generated ignored, bucket-scoped local object-storage credentials.\n'

printf '\nSetup complete. Start the stack with: docker compose up --build -d\n'
