-- CIQ-65: a photo of each bike in My Garage.
-- Photos are shrunk in the browser to a JPEG (longest side 1600 px) and kept in the private
-- Storage bucket `bike-photos` under '<user id>/<bike id>/<file>.jpg'; each rider can read and
-- write only their own folder. bikes.photo_path points at the current photo.

alter table public.bikes add column photo_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bike-photos', 'bike-photos', false, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

create policy "bike photos: own folder read" on storage.objects for select to authenticated
  using (bucket_id = 'bike-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "bike photos: own folder insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'bike-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "bike photos: own folder update" on storage.objects for update to authenticated
  using (bucket_id = 'bike-photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'bike-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "bike photos: own folder delete" on storage.objects for delete to authenticated
  using (bucket_id = 'bike-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
