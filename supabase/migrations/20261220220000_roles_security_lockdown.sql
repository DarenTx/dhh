-- Roles security lockdown (2026-12-20)
--
-- Public sign-up was open (Auth config disable_signup=false), so any Google
-- account could create an auth user. Several RLS policies then granted reads
-- (and note inserts) to every authenticated account, including accounts with
-- no user_roles row or is_active=false. Auth sign-up is now disabled in the
-- hosted project config (existing users and admin invites still work); this
-- migration makes RLS fail closed even if an unwanted auth user exists.
--
-- Role values are unchanged: admin | manager | view_only. The UI labels
-- manager as "Owner".

create or replace function private.current_app_role()
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select auth.jwt() -> 'app_metadata' ->> 'role'
$$;

create or replace function private.has_app_role(allowed_roles text[])
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(
    (auth.jwt() -> 'app_metadata' ->> 'is_active') = 'true'
      and (auth.jwt() -> 'app_metadata' ->> 'role') = any (allowed_roles),
    false
  )
$$;

-- Authenticated users need schema usage to evaluate the helpers in policies.
-- Revoke the default PUBLIC execute grant from every other private function
-- first, so granting usage does not expose trigger/maintenance functions.
revoke execute on all functions in schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.current_app_role() to authenticated;
grant execute on function private.has_app_role(text[]) to authenticated;
grant execute on function private.custom_access_token_hook(jsonb) to supabase_auth_admin;
grant execute on function private.sync_user_metadata() to supabase_auth_admin;

alter default privileges in schema private
  revoke execute on functions from public;
alter default privileges in schema public
  revoke execute on functions from public, anon, authenticated;

-- The retention cleanup RPC is maintenance-only; it was callable by anon and
-- authenticated through the Data API.
revoke execute on function public.run_ai_extraction_retention_cleanup()
  from public, anon, authenticated;
grant execute on function public.run_ai_extraction_retention_cleanup()
  to service_role;

-- RLS does not govern TRUNCATE/REFERENCES/TRIGGER, and anon needs no table
-- privileges at all in this private app.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke truncate, references, trigger on all tables in schema public
  from authenticated;
alter default privileges in schema public
  revoke all on tables from anon;
alter default privileges in schema public
  revoke truncate, references, trigger on tables from authenticated;

-- Add the active-role requirement to manager/admin policies that checked the
-- role but not is_active. Existing special conditions (row is_active, own
-- record, bucket, etc.) are preserved by appending to the current expression.
do $$
declare
  target record;
  allowed text;
  using_expr text;
  check_expr text;
begin
  for target in
    select *
    from (values
      ('public', 'audit_log', 'audit_log: admin and manager select', array['admin','manager']),
      ('public', 'bank_accounts', 'bank_accounts: manager select', array['admin','manager']),
      ('public', 'bank_transactions', 'bank_transactions: manager select', array['admin','manager']),
      ('public', 'expense_subcategories', 'expense_subcategories: admin and manager insert', array['admin','manager']),
      ('public', 'expense_subcategories', 'expense_subcategories: admin and manager select active', array['admin','manager']),
      ('public', 'expense_subcategories', 'expense_subcategories: admin and manager update', array['admin','manager']),
      ('public', 'inbox_items', 'inbox_items_manager_select', array['admin','manager']),
      ('public', 'inbox_items', 'inbox_items_manager_update', array['admin','manager']),
      ('public', 'inspection_photos', 'inspection_photos_delete', array['admin','manager']),
      ('public', 'inspection_photos', 'inspection_photos_insert', array['admin','manager']),
      ('public', 'inspection_photos', 'inspection_photos_update', array['admin','manager']),
      ('public', 'inspection_rooms', 'inspection_rooms_insert', array['admin','manager']),
      ('public', 'inspections', 'inspections_delete', array['admin','manager']),
      ('public', 'inspections', 'inspections_insert', array['admin','manager']),
      ('public', 'inspections', 'inspections_update', array['admin','manager']),
      ('public', 'irs_expense_categories', 'irs_expense_categories: admin and manager select', array['admin','manager']),
      ('public', 'lease_tenants', 'lease_tenants: admin and manager delete', array['admin','manager']),
      ('public', 'lease_tenants', 'lease_tenants: admin and manager insert', array['admin','manager']),
      ('public', 'leases', 'leases: admin and manager insert', array['admin','manager']),
      ('public', 'leases', 'leases: admin and manager update', array['admin','manager']),
      ('public', 'monthly_statements', 'monthly_statements: manager insert', array['admin','manager']),
      ('public', 'monthly_statements', 'monthly_statements: manager select', array['admin','manager']),
      ('public', 'monthly_statements', 'monthly_statements: manager update', array['admin','manager']),
      ('public', 'notes', 'notes: admin and manager update', array['admin','manager']),
      ('public', 'properties', 'properties: admin and manager insert', array['admin','manager']),
      ('public', 'properties', 'properties: admin and manager update', array['admin','manager']),
      ('public', 'property_market_values', 'property_market_values: admin and manager delete', array['admin','manager']),
      ('public', 'property_market_values', 'property_market_values: admin and manager insert', array['admin','manager']),
      ('public', 'property_market_values', 'property_market_values: admin and manager update', array['admin','manager']),
      ('public', 'property_room_templates', 'property_room_templates_insert', array['admin','manager']),
      ('public', 'telegram_messages', 'telegram_messages_manager_select', array['admin','manager']),
      ('public', 'tenants', 'tenants: admin and manager insert', array['admin','manager']),
      ('public', 'tenants', 'tenants: admin and manager update', array['admin','manager']),
      ('public', 'user_roles', 'user_roles: admin select all', array['admin']),
      ('public', 'user_roles', 'user_roles: admin update is_active', array['admin']),
      ('storage', 'objects', 'inspection_photos_storage_delete', array['admin','manager']),
      ('storage', 'objects', 'inspection_photos_storage_insert', array['admin','manager']),
      ('storage', 'objects', 'inspection_photos_storage_update', array['admin','manager']),
      ('storage', 'objects', 'property-photos: admin and manager insert', array['admin','manager']),
      ('storage', 'objects', 'property-photos: admin and manager update', array['admin','manager'])
    ) as t(schemaname, tablename, policyname, allowed_roles)
  loop
    select
      pg_get_expr(p.polqual, p.polrelid),
      pg_get_expr(p.polwithcheck, p.polrelid)
    into using_expr, check_expr
    from pg_policy p
    join pg_class c on c.oid = p.polrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = target.schemaname
      and c.relname = target.tablename
      and p.polname = target.policyname;

    if not found then
      raise exception 'policy not found: %.% %',
        target.schemaname, target.tablename, target.policyname;
    end if;

    allowed := 'private.has_app_role(array[' ||
      (select string_agg(quote_literal(r), ',') from unnest(target.allowed_roles) r) ||
      ']::text[])';

    if using_expr is not null then
      using_expr := '(' || using_expr || ') and ' || allowed;
    end if;
    if check_expr is not null then
      check_expr := '(' || check_expr || ') and ' || allowed;
    end if;

    execute format(
      'alter policy %I on %I.%I to authenticated%s%s',
      target.policyname,
      target.schemaname,
      target.tablename,
      case when using_expr is null then '' else ' using (' || using_expr || ')' end,
      case when check_expr is null then '' else ' with check (' || check_expr || ')' end
    );
  end loop;
end
$$;

-- Replace every broad "authenticated" / true policy with an active-role one.
-- View only may read the operational record (houses, leases, inspections,
-- notes, market values), but not documents or tenant contact details.
drop policy "document_files_select" on public.document_files;
create policy "document_files_select" on public.document_files
  for select to authenticated
  using (private.has_app_role(array['admin','manager']));

-- documents_select_manager already covers admin/manager, including inactive
-- document rows. Dropping the broad policy makes documents manager-only.
drop policy "documents_select" on public.documents;

drop policy "inspection_photos_select" on public.inspection_photos;
create policy "inspection_photos_select" on public.inspection_photos
  for select to authenticated
  using (private.has_app_role(array['admin','manager','view_only']));

drop policy "inspection_rooms_select" on public.inspection_rooms;
create policy "inspection_rooms_select" on public.inspection_rooms
  for select to authenticated
  using (private.has_app_role(array['admin','manager','view_only']));

drop policy "inspections_select" on public.inspections;
create policy "inspections_select" on public.inspections
  for select to authenticated
  using (
    is_active = true
    and private.has_app_role(array['admin','manager','view_only'])
  );

drop policy "lease_tenants: authenticated select" on public.lease_tenants;
create policy "lease_tenants: active role select" on public.lease_tenants
  for select to authenticated
  using (private.has_app_role(array['admin','manager','view_only']));

drop policy "leases: authenticated select" on public.leases;
create policy "leases: active role select" on public.leases
  for select to authenticated
  using (private.has_app_role(array['admin','manager','view_only']));

drop policy "notes: authenticated insert" on public.notes;
create policy "notes: admin and manager insert" on public.notes
  for insert to authenticated
  with check (private.has_app_role(array['admin','manager']));

drop policy "notes: authenticated select active" on public.notes;
create policy "notes: active role select active" on public.notes
  for select to authenticated
  using (
    is_active = true
    and private.has_app_role(array['admin','manager','view_only'])
  );

drop policy "properties: authenticated select" on public.properties;
create policy "properties: active role select" on public.properties
  for select to authenticated
  using (private.has_app_role(array['admin','manager','view_only']));

drop policy "property_market_values: authenticated select"
  on public.property_market_values;
create policy "property_market_values: active role select"
  on public.property_market_values
  for select to authenticated
  using (private.has_app_role(array['admin','manager','view_only']));

drop policy "property_room_templates_select" on public.property_room_templates;
create policy "property_room_templates_select" on public.property_room_templates
  for select to authenticated
  using (private.has_app_role(array['admin','manager','view_only']));

-- Full tenant rows include email/phone, so they are manager-only. View only
-- uses tenants_public below.
drop policy "tenants: authenticated select" on public.tenants;
create policy "tenants: admin and manager select" on public.tenants
  for select to authenticated
  using (private.has_app_role(array['admin','manager']));

-- A user may read their own role row only while active with a real role.
-- No-role and inactive accounts get no data, including role metadata.
drop policy "user_roles: select own row" on public.user_roles;
create policy "user_roles: select own row" on public.user_roles
  for select to authenticated
  using (
    (select auth.uid()) = user_id
    and private.has_app_role(array['admin','manager','view_only'])
  );

-- Storage: inspection/property photos follow inspections (view only may
-- look); lease documents follow documents (manager-only).
drop policy "inspection_photos_storage_select" on storage.objects;
create policy "inspection_photos_storage_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'inspection-photos'
    and private.has_app_role(array['admin','manager','view_only'])
  );

drop policy "lease_documents_storage_select" on storage.objects;
create policy "lease_documents_storage_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'lease-documents'
    and private.has_app_role(array['admin','manager'])
  );

drop policy "property-photos: authenticated select" on storage.objects;
create policy "property-photos: active role select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'property-photos'
    and private.has_app_role(array['admin','manager','view_only'])
  );

-- Any remaining policy that applied to PUBLIC (including anon) now applies
-- only to authenticated. Service-role access bypasses RLS as before.
do $$
declare
  target record;
begin
  for target in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname in ('public', 'storage')
      and roles = array['public']::name[]
  loop
    execute format(
      'alter policy %I on %I.%I to authenticated',
      target.policyname, target.schemaname, target.tablename
    );
  end loop;
end
$$;

-- Contact-free tenant projection for view only. This is intentionally a
-- security-definer-style view (the default): it bypasses the manager-only
-- tenants policy, excludes phone/email, and its WHERE clause still requires
-- an active app role, so no-role/inactive accounts see zero rows.
create or replace view public.tenants_public
with (security_barrier = true) as
select
  id,
  first_name,
  last_name,
  null::text as phone,
  null::text as email,
  is_active,
  created_by,
  created_at,
  updated_at
from public.tenants
where private.has_app_role(array['admin','manager','view_only']);

revoke all on public.tenants_public from public, anon;
grant select on public.tenants_public to authenticated;
grant select on public.tenants_public to service_role;

notify pgrst, 'reload schema';
