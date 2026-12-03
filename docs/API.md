# API reference

Base path: `/api/v1`. JSON requests use `Content-Type: application/json`; multipart file operations use `multipart/form-data`. All protected routes require `Authorization: Bearer <accessToken>`. Refresh is a cookie-only `POST` with no JSON body.

## Authentication

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/auth/register` | Public | Create an organization and first ADMIN |
| POST | `/auth/login` | Public, throttled | Authenticate, issue short-lived access token and refresh cookie |
| POST | `/auth/refresh` | Refresh cookie | Rotate refresh token; reuse revokes its token family |
| POST | `/auth/logout` | Refresh cookie optional | Revoke current refresh token and clear cookie |
| POST | `/auth/change-password` | Authenticated | Change password and revoke existing refresh sessions |
| GET | `/auth/me` | Authenticated | Return active user profile |

## Documents and folders

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/documents` | Authenticated | Search/filter/sort/page documents |
| POST | `/documents` | ADMIN, MANAGER, EMPLOYEE | Upload a single file with metadata |
| GET/PATCH | `/documents/{id}` | Authenticated / write roles | Read or edit metadata |
| GET | `/documents/{id}/content` | Authenticated | Stream a safe preview or attachment download |
| GET | `/documents/{id}/presigned-download` | Authenticated | Create a 5-minute signed download URL |
| GET/POST | `/documents/{id}/versions` | Authenticated / write roles | List or add a version |
| GET | `/documents/{id}/versions/{number}/content` | Authenticated | Download a specific version |
| POST | `/documents/{id}/versions/{number}/restore` | Write roles | Restore a historical version as a new version |
| POST | `/documents/{id}/copy` | Write roles | Copy object and metadata |
| POST | `/documents/{id}/archive`, `/restore`, `/trash`, `/restore-trash` | Write roles | Lifecycle transitions |
| POST | `/documents/{id}/favorite`, `/unfavorite` | Authenticated | Toggle favorite |
| POST | `/documents/{id}/legal-hold` | ADMIN, MANAGER | Set legal hold |
| DELETE | `/documents/{id}/purge` | ADMIN | Queue permanent object deletion; blocked by legal hold |
| POST | `/documents/bulk/{action}` | Write roles | Archive/restore/trash up to 100 selected records |
| GET/POST | `/folders` | Authenticated / write roles | Page or create a nested folder |
| PATCH/DELETE | `/folders/{id}` | Write roles / ADMIN or MANAGER | Rename or delete an empty folder |

Document query parameters include `collection`, `q`, `category`, `fileType`, `status`, `folderId`, `createdAfter`, `createdBefore`, `sortBy`, `sortDirection`, `page`, and `size` (server-capped at 100). `collection` supports active/default, `archive`, `trash`, `favorites`, and `recent`.

## Workspace and administration

| Method | Path | Access |
|---|---|---|
| GET | `/dashboard?months=6` | Authenticated |
| GET/PUT | `/settings` | Authenticated / ADMIN |
| GET/POST | `/users` | ADMIN or MANAGER |
| PATCH | `/users/me` | Authenticated |
| PATCH | `/users/{id}/role` | ADMIN or MANAGER |
| POST | `/users/{id}/activate`, `/deactivate` | ADMIN or MANAGER |
| GET | `/categories` | Authenticated |
| GET/PUT | `/retention`, `/retention/{category}` | ADMIN or MANAGER / ADMIN |
| GET | `/audit`, `/audit/export` | ADMIN or MANAGER |
| GET | `/notifications` | Authenticated |
| POST | `/notifications/{id}/read`, `/notifications/read-all` | Authenticated |

Full OpenAPI is served at `/api/v1/openapi`; Swagger UI is enabled for dev/test only by default. Protected resources return 401 when signed out and 403 when the role is insufficient. Cross-organization IDs return 404. Validation errors are JSON with a human-readable `message` and timestamp.

## Example upload

```bash
curl -b cookies.txt -H "Authorization: Bearer $ACCESS_TOKEN" \
  -F 'file=@report.pdf' -F 'description=Quarterly report' \
  -F 'category=Finance' -F 'tags=quarterly' \
  http://localhost:8080/api/v1/documents
```

The API does not trust client MIME types. It checks a supported extension and file signature, validates Office Open XML container structure, computes SHA-256, enforces the 25 MB cap, then writes to private S3-compatible storage.
