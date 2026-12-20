-- Capture drift found 2026-12-20 during migration reconciliation:
-- the inspection-photos storage bucket and its policies existed in the live
-- project but no migration created them (presumably created via dashboard).
-- Idempotent so it is a no-op against the current database.

insert into storage.buckets (id, name, public, allowed_mime_types)
values ('inspection-photos', 'inspection-photos', false,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

drop policy if exists "inspection_photos_storage_select" on storage.objects;
create policy "inspection_photos_storage_select"
  on storage.objects for select to authenticated
  using (bucket_id = 'inspection-photos');

drop policy if exists "inspection_photos_storage_insert" on storage.objects;
create policy "inspection_photos_storage_insert"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'inspection-photos'
    and ((select auth.jwt()) -> 'app_metadata' ->> 'role') in ('admin', 'manager')
  );

drop policy if exists "inspection_photos_storage_update" on storage.objects;
create policy "inspection_photos_storage_update"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'inspection-photos'
    and ((select auth.jwt()) -> 'app_metadata' ->> 'role') in ('admin', 'manager')
  );

drop policy if exists "inspection_photos_storage_delete" on storage.objects;
create policy "inspection_photos_storage_delete"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'inspection-photos'
    and ((select auth.jwt()) -> 'app_metadata' ->> 'role') in ('admin', 'manager')
  );
