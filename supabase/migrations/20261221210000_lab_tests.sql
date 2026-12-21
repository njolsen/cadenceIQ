-- CIQ-215: My Lab. The rider's lab tests (lactate, VO2max, RMR, DEXA, other), one row each, with
-- the key numbers they type in from the report (`results`, numbers only, checked in the app by
-- lib/labTests.js) and, optionally, the lab's report: a PDF or Word file in the private Storage
-- bucket `lab-reports` under '<user id>/<test id>/<file>'. `use_in_rides` marks the one test
-- whose thresholds the ride view may use (CIQ-217), at most one per rider. `source` is 'lab'
-- for a test done at a lab; tests done in CadenceIQ (CIQ-216) will be 'cadenceiq'.
-- Health data: only the rider sees it, it is never sent to AI.

create table public.lab_tests (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind          text not null check (kind in ('lactate', 'vo2max', 'rmr', 'dexa', 'other')),
  source        text not null default 'lab' check (source in ('lab', 'cadenceiq')),
  test_date     date not null,
  name          text check (char_length(name) <= 120),
  lab           text check (char_length(lab) <= 120),
  results       jsonb not null default '{}',
  notes         text check (char_length(notes) <= 2000),
  report_path   text,
  report_name   text check (char_length(report_name) <= 200),
  use_in_rides  boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (jsonb_typeof(results) = 'object')
);

create index lab_tests_user_idx on public.lab_tests (user_id, test_date desc);
create unique index lab_tests_one_for_rides on public.lab_tests (user_id) where use_in_rides;

create trigger set_updated_at before update on public.lab_tests
  for each row execute function public.set_updated_at();

alter table public.lab_tests enable row level security;
create policy "own rows: read"   on public.lab_tests for select to authenticated using ((select auth.uid()) = user_id);
create policy "own rows: insert" on public.lab_tests for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own rows: update" on public.lab_tests for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own rows: delete" on public.lab_tests for delete to authenticated using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.lab_tests to authenticated;

-- The reports: PDF or Word, 10 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lab-reports', 'lab-reports', false, 10485760, array[
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
])
on conflict (id) do nothing;

create policy "lab reports: own folder read" on storage.objects for select to authenticated
  using (bucket_id = 'lab-reports' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "lab reports: own folder insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'lab-reports' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "lab reports: own folder update" on storage.objects for update to authenticated
  using (bucket_id = 'lab-reports' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'lab-reports' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "lab reports: own folder delete" on storage.objects for delete to authenticated
  using (bucket_id = 'lab-reports' and (storage.foldername(name))[1] = (select auth.uid())::text);
