-- CIQ-15: daily fitness (CTL), fatigue (ATL) and form (TSB), stored so Analytics loads
-- instantly and every screen and job shows the same numbers.
--
-- One row per rider per day, from the first ride in the 2-year window to today, computed by
-- src/lib/pmc.js from every saved activity (merged across sources, scored at the profile's
-- FTP). Written by the nightly job (service key) and by the app when it recomputes after
-- loading rides (own rows only). Values are kept to 2 decimals; screens round for display.

create table public.daily_metrics (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date        date not null,
  tss         numeric(6,1) not null default 0,  -- the day's training stress (sum of its rides)
  ctl         numeric(6,2) not null,
  atl         numeric(6,2) not null,
  tsb         numeric(6,2) not null,            -- ctl - atl, end of day
  ftp         integer,                          -- FTP the rides were scored with (null = duration estimates)
  computed_at timestamptz not null default now(),
  primary key (user_id, date)
);

alter table public.daily_metrics enable row level security;
create policy "own rows: read"   on public.daily_metrics for select to authenticated using ((select auth.uid()) = user_id);
create policy "own rows: insert" on public.daily_metrics for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own rows: update" on public.daily_metrics for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own rows: delete" on public.daily_metrics for delete to authenticated using ((select auth.uid()) = user_id);
