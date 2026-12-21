# Email capture pipeline

Momentum Real Estate mail forwarded to the Resend receiving address hits the
`inbound-email` Edge Function (`supabase/functions/inbound-email/`), which
classifies each attachment with Gemini and files it — no human or external
agent in the loop. Decision logic lives in `capture-logic.ts` (pure,
unit-tested); `index.ts` owns I/O.

## Security

- The function is a webhook, so `verify_jwt = false` (pinned in
  `supabase/config.toml`); it authenticates requests itself.
- **Resend deliveries** are Svix-verified when the `RESEND_WEBHOOK_SECRET`
  Edge Function secret is set. Until it is set, a caller can only name a
  real received `email_id` — the function fetches that email from Resend and
  the fetched sender must pass the allowlist — so content cannot be
  injected, and reprocessing is idempotent.
  - **Manual step to finish this:** Resend dashboard → Webhooks → the
    receiving endpoint → copy the signing secret (`whsec_…`) → Supabase
    dashboard → Edge Functions → Secrets → add `RESEND_WEBHOOK_SECRET`.
    From then on, unsigned/badly-signed deliveries get 401.
- **Direct JSON payloads** (file content inline) always require the
  `x-capture-secret` header to match the `CAPTURE_SECRET` Edge Function
  secret; if the secret is unset, direct payloads are rejected.
- **Sender allowlist:** only `@okcmomentum.com` senders are processed.
  Anything else is recorded on `inbound_emails` with status `quarantined`
  and dropped — never classified or filed.

## What happens to each attachment

1. SHA-256 is recorded in `attachment_hashes` (sightings counter).
   Blocklisted hashes, hashes already filed/queued, and hashes seen 3+
   times (sender logos and other boilerplate) are skipped.
2. Inline images (logo/signature art) are skipped.
3. Unsupported types and files over 15 MB queue in the Inbox with the error
   noted — never silently dropped. (Files over the 20 MB bucket limit queue
   without a stored copy.)
4. Gemini classifies with the email subject/body as context:
   `lease | statement | invoice | inspection | notice | insurance | tax |
legal | other | junk`, plus `is_document`, `scope` (`house`/`llc`),
   matched house, and confidence. Junk is dropped and logged in
   `inbound_emails.results`.
5. Filing:
   - **Lease** (confidence ≥ 0.85, house matched, dates/rent present):
     lease + tenants created, PDF filed to the house.
   - **Statement**: rows parsed and math-checked into `monthly_statements`,
     the PDF itself filed as an LLC-wide document, Telegram heads-up sent.
     Failed checks queue in the Inbox instead.
   - **Other documents**: confidence ≥ 0.85 files to the house
     (`scope=house`) or LLC-wide with `property_id` null (`scope=llc`) —
     but only while the rollout flag below is on. Everything else queues
     in the Inbox with the classifier's guess in `inbox_items.payload`
     (`kind, title, summary, confidence, property_id, property_address,
scope, storage_path, bucket, content_type, original_name, sha256,
error, from, subject, would_auto_file`).
6. Per-attachment failures queue that one file in the Inbox with the error;
   the rest of the email still processes. Retries are idempotent
   (processed `message_id` short-circuits; hash dedupe against
   `documents.sha256` and inbox payloads prevents double-filing).

## Rollout flag: document auto-file

`capture_settings.document_auto_file` starts **false**: confident documents
(except leases/statements, which always run) queue in the Inbox with
`payload.would_auto_file = true`, so the guesses can be eyeballed first.
Flip it from the Inbox UI toggle, or by SQL:

```sql
update public.capture_settings
set value = 'true'::jsonb, updated_at = now()
where key = 'document_auto_file';
```

Dismissing an Inbox item blocklists its hash in `attachment_hashes`, so the
same file is never queued again.

## Deploying the function

The Supabase helper deploys a single file, so bundle the pure module in:

```bash
python3 scripts/bundle-inbound-email.py /tmp/inbound-email.ts
python3 ~/workspace/custom-connectors/custom.supabase/bin/supabase_api.py \
  deploy-function vmzmwdqnnnojzrjpdlnj inbound-email /tmp/inbound-email.ts --no-verify-jwt
```
