# Document upload completion

`complete-document-upload` is the authenticated path for putting a file
into the `documents` bucket against a `documents` record. It exists
because records were created (via SQL) before their files reached
storage, leaving `storage_path`s that point at missing objects and
descriptions carrying a "file upload to storage is pending" note — with
no app path to attach the missing file. Direct storage/table writes
from agents or scripts are not an acceptable substitute: they bypass
the role check, the hash check, and RLS.

Staging and production share one Supabase project, so deploying this
function makes it live for both at once. That is safe by design: it is
additive and inert until an authenticated admin/manager calls it, and
no existing function, table, or policy changes.

## API

`POST /functions/v1/complete-document-upload`, `verify_jwt = true`,
`multipart/form-data` with a `file` part plus one of:

- **Complete an existing record:** `document_id` (uuid). The file is
  stored at the record's recorded `storage_path` — the caller never
  supplies a path.
- **Create a new document:** `title`, optional `description`, optional
  `property_id` (omit for LLC-wide). The record is inserted inactive
  with the pending note, the file stored at a server-derived
  `documents/<id>/<filename>` path, verified, then activated.

Responses: `200`/`201` with `{ ok, document_id, storage_path, sha256,
size_bytes, content_type, already_present, created }`, or
`{ error, … }` with 400/401/403/404/409/413/415/422/502.

## Security and integrity rules

- Authorization header required (401); `auth.getUser()` validates the
  token (401); `user_roles` (read with the service role, the only
  service-role use) must show an **active admin or manager** (403 —
  `view_only` included, and a role-read error fails closed).
- All document/storage work runs under the **caller's JWT**, so RLS
  re-enforces admin/manager on every read and write.
- Validation runs before any write: non-empty, ≤ 20 MiB (bucket limit),
  declared content type on the bucket allowlist (pdf/jpeg/png/gif/
  webp/heic/heif), and magic bytes matching the declared type.
- SHA-256 of the bytes must equal the record's recorded `sha256` when
  one is present (422, nothing written). Creates dedupe by hash: the
  same bytes already filed return 409 with `existing_document_id`.
- Uploads use `upsert: false`. An object already present is
  hash-verified: identical bytes are idempotent success, different
  bytes are a 409 and are never overwritten.
- After upload the object is downloaded and re-hashed; only then is
  the row finalized last (pending note stripped, `sha256` recorded,
  `is_active = true`). Any failure leaves the record visibly pending
  and safe to retry — completion is idempotent.
- Inactive records without the pending note are refused (409):
  completing one would silently resurrect a deleted document.

The inbound-email pipeline is unchanged: it already uploads via the
service role after its own webhook authentication and hash dedupe.

## Using it

- **In the app:** documents whose file is pending show a "File
  pending" badge and an **Attach file** button (Documents page,
  manager/admin only).
- **In bulk:** `scripts/file-documents.mjs <manifest.json>` with
  `DHH_ACCESS_TOKEN` set to a signed-in admin/manager access token.
  The manifest format is documented at the top of the script;
  `--dry-run` verifies local files and hashes without calling the
  function. Re-running is safe (idempotent completion, hash dedupe).

## Deploying

The Supabase helper deploys a single file, so bundle the pure module
in (same pattern as inbound-email). JWT verification stays **on**:

```bash
python3 scripts/bundle-complete-document-upload.py /tmp/complete-document-upload.ts
python3 ~/workspace/custom-connectors/custom.supabase/bin/supabase_api.py \
  deploy-function vmzmwdqnnnojzrjpdlnj complete-document-upload /tmp/complete-document-upload.ts
```

Pure validation logic lives in
`supabase/functions/complete-document-upload/upload-logic.ts` and is
unit-tested by `upload-logic.spec.ts` (`npm test` runs it with the
other function specs).
