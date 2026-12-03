#!/usr/bin/env python3
"""Create the ignored, bucket-scoped S3 identity config used by local SeaweedFS."""

import json
import re
from pathlib import Path

root = Path(__file__).resolve().parent.parent
values: dict[str, str] = {}
for raw_line in (root / ".env").read_text(encoding="utf-8").splitlines():
    line = raw_line.strip()
    if not line or line.startswith("#") or "=" not in line:
        continue
    key, value = line.split("=", 1)
    values[key.strip()] = value.strip()

access_key = values.get("S3_ACCESS_KEY", "")
secret_key = values.get("S3_SECRET_KEY", "")
bucket = values.get("S3_BUCKET", "")
if not re.fullmatch(r"[A-Za-z0-9_-]{3,20}", access_key):
    raise SystemExit("S3_ACCESS_KEY must be 3–20 letters, digits, hyphens, or underscores")
if len(secret_key) < 32 or any(character.isspace() for character in secret_key):
    raise SystemExit("S3_SECRET_KEY must contain at least 32 non-whitespace characters")
if not re.fullmatch(r"[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]", bucket):
    raise SystemExit("S3_BUCKET must be a valid 3–63 character lowercase S3 bucket name")

config = {
    "identities": [
        {
            "name": "cloudvault-api",
            "credentials": [{"accessKey": access_key, "secretKey": secret_key}],
            "actions": [f"Read:{bucket}", f"Write:{bucket}", f"List:{bucket}"],
        }
    ]
}
destination = root / "storage" / "seaweedfs" / "s3.json"
destination.parent.mkdir(parents=True, exist_ok=True)
destination.write_text(json.dumps(config, indent=2) + "\n", encoding="utf-8")
destination.chmod(0o600)
