-- Website visit log (2026-12-24).
--
-- One row per signed-in owner per day per host, inserted best-effort by
-- the web app on load, so Daren can tell whether Dedra/Kindra use the
-- website (auth last_sign_in_at only moves on a fresh sign-in, and
-- Mini App magic-link sign-ins pollute it). Host distinguishes
-- production from staging, so Daren's staging testing is not mistaken
-- for sisters' real use.
--
-- RLS fails closed: an authenticated owner may insert only their own
-- row; admin may read. Anon has no privileges.
create table if not exists public.app_visits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  host text not null,
  path text,
  visited_at timestamptz not null default now()
);

create index if not exists app_visits_visited_idx
  on public.app_visits (visited_at desc);
create index if not exists app_visits_user_idx
  on public.app_visits (user_id, visited_at desc);

alter table public.app_visits enable row level security;

revoke all on public.app_visits from anon, authenticated;
grant select, insert on public.app_visits to authenticated;
grant all on public.app_visits to service_role;

drop policy if exists app_visits_insert_own on public.app_visits;
create policy app_visits_insert_own
  on public.app_visits
  for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and private.has_app_role(array['admin', 'manager', 'view_only'])
  );

drop policy if exists app_visits_admin_select on public.app_visits;
create policy app_visits_admin_select
  on public.app_visits
  for select
  to authenticated
  using (private.has_app_role(array['admin']));

comment on table public.app_visits is
  'Website visits: one row per signed-in owner per day per host. Admin read, owner insert-own.';
