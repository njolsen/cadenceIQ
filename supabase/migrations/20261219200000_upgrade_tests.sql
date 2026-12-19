-- CIQ-195: "Did that upgrade make me faster?" as a guided test.
-- Ordinary rides can't answer it (route, wind, temperature, drafting and fitness move speed far
-- more than a part), so the rider rides one course the same way before and after a change and
-- logs the conditions. One row per test: the change it's about, the course and pacing, and the
-- runs (which saved rides, before or after, wind, temperature). The rides themselves stay in
-- activities; a run points at one by `<source>_<external_id>`. Only the rider sees it.

create table public.upgrade_tests (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bike_id       uuid not null,
  change_key    text not null check (change_key ~ '^(part|fit|bike):[0-9a-f-]{36}$'),
  change_date   date not null,
  change_label  text not null check (char_length(change_label) <= 200),
  course        jsonb not null default '{}',  -- { name, kind: loop | climb, pacing: power | hr | feel, target }
  runs          jsonb not null default '[]',  -- [{ ride, side: before | after, wind: calm | light | strong, tempC, note }]
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (user_id, change_key),
  foreign key (bike_id, user_id) references public.bikes (id, user_id) on delete cascade,
  check (jsonb_typeof(course) = 'object' and jsonb_typeof(runs) = 'array' and jsonb_array_length(runs) <= 40)
);

create index upgrade_tests_bike_idx on public.upgrade_tests (bike_id, user_id);

create trigger set_updated_at before update on public.upgrade_tests
  for each row execute function public.set_updated_at();

alter table public.upgrade_tests enable row level security;
create policy "own rows: read"   on public.upgrade_tests for select to authenticated using ((select auth.uid()) = user_id);
create policy "own rows: insert" on public.upgrade_tests for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own rows: update" on public.upgrade_tests for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own rows: delete" on public.upgrade_tests for delete to authenticated using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.upgrade_tests to authenticated;
