-- CIQ-11: bike fits, one row per fit so earlier fits stay as history.

create table public.bike_fits (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bike_id       uuid not null,
  fit_date      date not null,
  fitter        text,
  fitter_email  text,
  fitter_phone  text,
  weight_kg     numeric(5,1),                  -- athlete's weight at the fit; drives the refit hint
  measurements  jsonb not null default '[]',   -- [{ label, value }], value as written ('710 mm', '−12 mm')
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  foreign key (bike_id, user_id) references public.bikes (id, user_id) on delete cascade
);

create index bike_fits_bike_idx on public.bike_fits (bike_id, user_id, fit_date);
create index bike_fits_user_idx on public.bike_fits (user_id);

create trigger set_updated_at before update on public.bike_fits
  for each row execute function public.set_updated_at();

alter table public.bike_fits enable row level security;
create policy "own rows: read"   on public.bike_fits for select to authenticated using ((select auth.uid()) = user_id);
create policy "own rows: insert" on public.bike_fits for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own rows: update" on public.bike_fits for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own rows: delete" on public.bike_fits for delete to authenticated using ((select auth.uid()) = user_id);
