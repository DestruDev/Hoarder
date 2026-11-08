-- Profile pictures in Supabase Storage.
--
-- Public bucket: avatars are shown on profiles, the feed and people search, so
-- they load from a plain public URL (profiles.avatar_url). Each account owns the
-- folder named after its user id and keeps one file there, <uid>/avatar.jpg,
-- overwritten on change (the app adds ?v=<time> to the URL to bust caches).
-- The app resizes to 512px JPEG before upload; the limits below enforce it.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Upserting needs select + insert + update on the object; removing needs delete.
-- All are limited to your own folder. Public reads go through the public URL,
-- not these policies.
create policy "Read own avatar files" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Upload own avatar" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Replace own avatar" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Remove own avatar" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
