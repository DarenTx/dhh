-- LLC-wide notes (2026-12-22)
--
-- A note with no house/tenant/lease parent is an LLC-wide note: a fact
-- about the business as a whole ("Property taxes are paid", bank or
-- accountant matters). Until now notes_has_parent forbade those, so the
-- Telegram bot queued LLC-wide facts as dismiss-only Inbox cards and they
-- had no home in the app. Daren approved LLC notes with a place to see
-- them (Home section + LLC Notes page).
--
-- Visibility: LLC notes are business records, like Money/Documents/Inbox,
-- so admin/manager only. House/tenant/lease notes keep their existing
-- visibility (view_only can still read them).

alter table public.notes drop constraint if exists notes_has_parent;

comment on table public.notes is
  'Notes. All of property_id/tenant_id/lease_id null = LLC-wide note (admin/manager only).';

drop policy if exists "notes: active role select active" on public.notes;
create policy "notes: select by role and scope"
  on public.notes
  for select
  to authenticated
  using (
    is_active = true
    and (
      private.has_app_role(array['admin', 'manager'])
      or (
        private.has_app_role(array['view_only'])
        and (property_id is not null or tenant_id is not null or lease_id is not null)
      )
    )
  );
