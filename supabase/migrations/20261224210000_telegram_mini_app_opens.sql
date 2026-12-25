-- Telegram Mini App usage log (2026-12-24).
--
-- One row per successful telegram-auth (i.e. each Mini App open that
-- minted a session), so Daren can tell whether Dedra/Kindra are actually
-- using the pinned link. Written best-effort by the telegram-auth Edge
-- Function (service role); a failed insert never blocks sign-in.
--
-- RLS fails closed: admin may read; no insert/update/delete policies, so
-- only the service role can write. Anon has no privileges.
create table if not exists public.telegram_mini_app_opens (
  id uuid primary key default gen_random_uuid(),
  telegram_user_id bigint not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  start_param text,
  opened_at timestamptz not null default now()
);

create index if not exists telegram_mini_app_opens_opened_idx
  on public.telegram_mini_app_opens (opened_at desc);
create index if not exists telegram_mini_app_opens_person_idx
  on public.telegram_mini_app_opens (display_name, opened_at desc);

alter table public.telegram_mini_app_opens enable row level security;

revoke all on public.telegram_mini_app_opens from anon, authenticated;
grant select on public.telegram_mini_app_opens to authenticated;
grant all on public.telegram_mini_app_opens to service_role;

drop policy if exists telegram_mini_app_opens_admin_select
  on public.telegram_mini_app_opens;
create policy telegram_mini_app_opens_admin_select
  on public.telegram_mini_app_opens
  for select
  to authenticated
  using (private.has_app_role(array['admin']));

comment on table public.telegram_mini_app_opens is
  'Telegram Mini App opens: one row per successful telegram-auth. Admin read, service-role write.';
