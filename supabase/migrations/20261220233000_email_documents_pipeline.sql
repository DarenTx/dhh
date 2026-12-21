-- Email -> documents pipeline hardening (2026-12-20, approved by Daren).
--
-- capture_settings: runtime switches for the inbound-email function. Seeded
-- with document_auto_file=false for the rollout period: confident documents
-- queue in the Inbox (payload.would_auto_file=true) until a manager flips
-- this on from the app or by SQL. Leases and statements are exempt.
--
-- attachment_hashes: SHA-256 sightings for every inbound attachment. A hash
-- seen 3+ times (e.g. a sender's logo) or blocklisted by a manager on
-- Inbox dismiss is auto-skipped by the function.
--
-- documents.sha256: dedupe key so the same file is never filed twice.
-- documents.uploaded_by drops NOT NULL: it defaulted to auth.uid(), which is
-- null for service-role (email capture) inserts, so those inserts failed.
-- Null now means "automated", matching created_by on the other tables.
--
-- inbound_emails.results: per-attachment outcome log (filed / queued /
-- skipped-junk / duplicate / error), so dropped junk is auditable.

create table if not exists public.capture_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

insert into public.capture_settings (key, value)
values ('document_auto_file', 'false'::jsonb)
on conflict (key) do nothing;

create table if not exists public.attachment_hashes (
  sha256 text primary key,
  sightings int not null default 1,
  blocklisted bool not null default false,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  example_name text
);

alter table public.documents add column if not exists sha256 text;
create index if not exists documents_sha256_idx
  on public.documents (sha256) where sha256 is not null;
alter table public.documents alter column uploaded_by drop not null;

alter table public.inbound_emails add column if not exists results jsonb;

-- Dedupe lookup against queued/reviewed inbox payloads.
create index if not exists inbox_items_payload_sha256_idx
  on public.inbox_items ((payload ->> 'sha256'))
  where payload ->> 'sha256' is not null;

-- RLS: active admin/manager only (private.has_app_role, see the roles
-- lockdown migration). Service role bypasses RLS for the Edge Function.
alter table public.capture_settings enable row level security;
alter table public.attachment_hashes enable row level security;

drop policy if exists capture_settings_manager_select on public.capture_settings;
create policy capture_settings_manager_select on public.capture_settings
  for select to authenticated
  using (private.has_app_role(array['admin', 'manager']));

drop policy if exists capture_settings_manager_update on public.capture_settings;
create policy capture_settings_manager_update on public.capture_settings
  for update to authenticated
  using (private.has_app_role(array['admin', 'manager']))
  with check (private.has_app_role(array['admin', 'manager']));

drop policy if exists attachment_hashes_manager_select on public.attachment_hashes;
create policy attachment_hashes_manager_select on public.attachment_hashes
  for select to authenticated
  using (private.has_app_role(array['admin', 'manager']));

drop policy if exists attachment_hashes_manager_insert on public.attachment_hashes;
create policy attachment_hashes_manager_insert on public.attachment_hashes
  for insert to authenticated
  with check (private.has_app_role(array['admin', 'manager']));

drop policy if exists attachment_hashes_manager_update on public.attachment_hashes;
create policy attachment_hashes_manager_update on public.attachment_hashes
  for update to authenticated
  using (private.has_app_role(array['admin', 'manager']))
  with check (private.has_app_role(array['admin', 'manager']));

revoke all on public.capture_settings from public, anon;
revoke all on public.attachment_hashes from public, anon;
grant select, update on public.capture_settings to authenticated;
grant select, insert, update on public.attachment_hashes to authenticated;
grant all on public.capture_settings to service_role;
grant all on public.attachment_hashes to service_role;

notify pgrst, 'reload schema';
