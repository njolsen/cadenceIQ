-- CIQ-64: a fitter's PDF report attached to a bike fit.
-- Files live in the private Storage bucket `fit-reports` under '<user id>/<fit id>/<file>.pdf';
-- each rider can read and write only their own folder. bike_fits keeps the path and the
-- original file name to show.

alter table public.bike_fits
  add column report_path text,
  add column report_name text check (char_length(report_name) <= 200);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fit-reports', 'fit-reports', false, 10485760, array['application/pdf'])
on conflict (id) do nothing;

create policy "fit reports: own folder read" on storage.objects for select to authenticated
  using (bucket_id = 'fit-reports' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "fit reports: own folder insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'fit-reports' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "fit reports: own folder update" on storage.objects for update to authenticated
  using (bucket_id = 'fit-reports' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'fit-reports' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "fit reports: own folder delete" on storage.objects for delete to authenticated
  using (bucket_id = 'fit-reports' and (storage.foldername(name))[1] = (select auth.uid())::text);
