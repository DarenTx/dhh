# Email capture pipeline

Mail forwarded to the Resend receiving address hits the `inbound-email`
Edge Function (`supabase/functions/inbound-email/`), which classifies each
attachment with Gemini and files it — no human or external agent in the
loop. Decision logic lives in `capture-logic.ts` (pure, unit-tested);
`index.ts` owns I/O.

## Sender trust tiers

Attachments are accepted from **any** sender (Daren, 2026-12-20 — lawyer,
accountant, and others send documents too), with two trust levels:

- **Trusted** (`@okcmomentum.com`): full pipeline. Confident leases and
  statements run their structured paths; other documents auto-file when
  the rollout flag is on.
- **Unknown** (everyone else): every attachment queues in the Inbox for
  human approval, badged "Unknown sender — approval required"
  (`payload.sender_trusted = false`). Nothing auto-files, no lease is
  auto-created, no statement is auto-parsed — even at 0.99 confidence.
  The classifier still runs so the queue card carries a title/summary/
  house guess, and the file waits under `unfiled/` until filed or
  dismissed. Junk filtering (inline logos, repeat/blocklisted hashes,
  classifier junk) and hash dedupe apply to both tiers, so signature
  logos from any sender are dropped, not queued.

## Security

- The function is a webhook, so `verify_jwt = false` (pinned in
  `supabase/config.toml`); it authenticates requests itself.
- **Resend deliveries** are Svix-verified when the `RESEND_WEBHOOK_SECRET`
  Edge Function secret is set. Until it is set, a caller can only name a
  real received `email_id` — the function fetches that email from Resend —
  so content cannot be injected, and reprocessing is idempotent. Mail sent
  directly to the capture address by a stranger is processed as an unknown
  sender: attachments queue for approval at worst, never auto-file.
  - **Manual step to finish this:** Resend dashboard → Webhooks → the
    receiving endpoint → copy the signing secret (`whsec_…`) → Supabase
    dashboard → Edge Functions → Secrets → add `RESEND_WEBHOOK_SECRET`.
    From then on, unsigned/badly-signed deliveries get 401.
- **Direct JSON payloads** (file content inline) always require the
  `x-capture-secret` header to match the `CAPTURE_SECRET` Edge Function
  secret; if the secret is unset, direct payloads are rejected.
- **Sender tiers** (above) replace the old allowlist: unknown senders are
  queued, never dropped and never auto-filed. Rows quarantined under the
  old policy reprocess under tiers if redelivered.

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
5. Filing (trusted senders; unknown senders always queue — see tiers):
   - **Lease** (confidence ≥ 0.85, house matched, dates/rent present):
     lease + tenants created, PDF filed to the house.
   - **Statement**: rows parsed and math-checked into `monthly_statements`,
     the PDF itself filed as an LLC-wide document, Telegram heads-up sent
     with a **📊 See the numbers** button deep-linking to the Mini App
     Money tab at the statement month (plus a per-owner 72h
     `money-YYYY-MM` intent so a dropped `startapp` still lands there —
     see docs/telegram-mini-app.md). Failed checks queue in the Inbox
     instead, with no announcement.
   - **Other documents**: confidence ≥ 0.85 files to the house
     (`scope=house`) or LLC-wide with `property_id` null (`scope=llc`) —
     but only while the rollout flag below is on. Everything else queues
     in the Inbox with the classifier's guess in `inbox_items.payload`
     (`kind, title, summary, confidence, property_id, property_address,
scope, storage_path, bucket, content_type, original_name, sha256,
error, from, subject, would_auto_file, sender_trusted`).
6. Per-attachment failures queue that one file in the Inbox with the error;
   the rest of the email still processes. Retries are idempotent
   (processed `message_id` short-circuits; hash dedupe against
   `documents.sha256` and inbox payloads prevents double-filing).

## Rollout flag: document auto-file

`capture_settings.document_auto_file` starts **false**: confident documents
from trusted senders (except leases/statements, which always run) queue in
the Inbox with `payload.would_auto_file = true`, so the guesses can be
eyeballed first. The flag never applies to unknown senders — they queue
regardless, with `would_auto_file = false`.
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

## Gmail filter (manual step — Daren)

The pipeline only sees mail that reaches the capture address
(`capture@luneiwhepi.resend.app`). Today the Gmail filter on
daren@dahlkids.com forwards only `mgmt@okcmomentum.com` mail, so lawyer/
accountant attachments never arrive. To widen it (Gmail on desktop):

1. Settings (gear) → See all settings → Filters and Blocked Addresses →
   edit the existing capture filter (or Create a new filter).
2. Search criteria:
   - **Has the words:** `has:attachment`
   - **Doesn't have:** `category:promotions OR category:social OR category:forums`
     (keeps bulk mail with attachments out; the junk filter is the backstop,
     but every forwarded attachment costs a classification and, from
     unknown senders, an Inbox card — volume matters)
   - Leave **From** empty to accept any sender. (Narrower alternative:
     `from:(okcmomentum.com OR <lawyer domain> OR <accountant domain>)`
     with `has:attachment` — less Inbox noise, but new senders must be
     added by hand.)
3. Action: **Forward it to** `capture@luneiwhepi.resend.app`. Do not check
   "Delete it" — the original stays in the inbox. Optionally also
   "Skip Inbox / Apply label: DHH capture" if the forwarded copies clutter.
4. Save. Filters apply to new mail only; use "Also apply filter to matching
   conversations" once if backfilling recent lawyer/accountant mail is
   wanted (expect a burst of Inbox cards, all unknown-sender queued).

Warnings: forwarding `has:attachment` mail forwards personal attachments
too — they queue in the shared Inbox visible to all three siblings, so
consider the narrower sender list if that is a concern. Dismissing an
Inbox card with "Always ignore this file" blocklists that exact file;
recurring boilerplate auto-skips after 3 sightings.

When `admin@dahlheritagehomes.com` is connected as the business mailbox,
move this filter there (same settings) and retire the one on
daren@dahlkids.com, so business capture no longer depends on a personal
inbox. Mail to admin@ that forwards into daren@dahlkids.com keeps its
original From, so tiers still classify by the true sender meanwhile.
