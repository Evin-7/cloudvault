#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

sed_inplace() {
  if sed --version >/dev/null 2>&1; then sed -i "$@"; else sed -i '' "$@"; fi
}

# Replace a single .env key without interpolating random credentials into sed
# expressions (the generated base64 demo password can contain `/` and `+`).
set_env() {
  python3 - "$1" "$2" <<'PY'
from pathlib import Path
import sys

key, value = sys.argv[1:]
path = Path(".env")
lines = path.read_text(encoding="utf-8").splitlines()
replacement = f"{key}={value}"
for index, line in enumerate(lines):
    if line.startswith(f"{key}="):
        lines[index] = replacement
        break
else:
    lines.append(replacement)
path.write_text("\n".join(lines) + "\n", encoding="utf-8")
PY
}

if [[ ! -f .env ]]; then
  cp .env.example .env
  db_pass="$(openssl rand -hex 24)"
  s3_user="cv$(openssl rand -hex 9)"
  s3_pass="$(openssl rand -hex 24)"
  admin_pass="$(openssl rand -base64 24 | tr -d '\n')"
  set_env POSTGRES_PASSWORD "$db_pass"
  set_env S3_ACCESS_KEY "$s3_user"
  set_env S3_SECRET_KEY "$s3_pass"
  set_env DEMO_ADMIN_PASSWORD "$admin_pass"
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
  set_env S3_ACCESS_KEY "$s3_user"
  set_env S3_SECRET_KEY "$s3_pass"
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
