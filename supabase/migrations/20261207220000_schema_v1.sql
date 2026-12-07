-- CadenceIQ schema v1 (CIQ-6)
--
-- Rules every table follows:
--   * Each row belongs to one user (user_id → auth.users). Row-level security limits every
--     read and write to the signed-in user's own rows, even while there is only one user.
--   * Child rows can only point at the same user's parent rows: parents expose a unique
--     (id, user_id) pair and children reference that pair, never id alone.
--   * Units are metric (meters, kg, seconds). The app converts for display per
--     profiles.units. Calendar dates are local 'YYYY-MM-DD' dates, matching the frontend.
--   * Values the app can derive (component wear status, bike mileage, CTL/ATL/TSB, power
--     zones from FTP) are not stored, so they can never drift from their source data.

-- ── Shared helpers ─────────────────────────────────────────────────────────────

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ── profiles: one row per user, created automatically at sign-up ──────────────

create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  first_name  text,
  last_name   text,
  location    text,
  ftp         integer check (ftp between 50 and 700),
  weight_kg   numeric(5,2) check (weight_kg between 30 and 200),
  zones       jsonb,                 -- custom power zones; null = computed from ftp
  units       text not null default 'imperial' check (units in ('imperial', 'metric')),
  timezone    text not null default 'UTC',  -- IANA name; turns synced timestamps into local dates
  avatar_url  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── seasons & races ───────────────────────────────────────────────────────────

create table public.seasons (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text,
  start_date  date not null,
  end_date    date not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (end_date >= start_date),
  unique (id, user_id)
);

create table public.races (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  season_id    uuid,
  name         text not null,
  date         date not null,
  priority     text not null default 'B' check (priority in ('A', 'B', 'C')),
  event_type   text,                -- 'Crit' | 'Road Race' | 'Time Trial' | 'Gran Fondo' | 'Other' (lib/races.js)
  distance     text,
  location     text,
  goal         text,
  url          text,
  registered   boolean not null default false,
  source       text not null default 'manual' check (source in ('manual', 'bikereg')),
  external_id  text,                -- BikeReg event id when source = 'bikereg'
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  foreign key (season_id, user_id) references public.seasons (id, user_id) on delete set null (season_id)
);
-- Races are also the calendar's "event" items: one source of truth, not a copy per screen.

-- ── garage: bikes & components ────────────────────────────────────────────────

create table public.bikes (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name              text not null,
  category          text not null default 'Road',  -- 'Road' | 'TT' | 'Gravel' | 'Trainer' | 'Shoes' | 'Helmet' | ...
  color             text,
  purchased_on      date,
  base_distance_m   numeric(12,1) not null default 0,  -- odometer before CadenceIQ tracked it
  groupset          jsonb,           -- { brand, group, actuation }
  wheelset          jsonb,           -- { brand, depth }
  strava_gear_id    text,            -- links Strava rides to this bike (CIQ-12)
  retired_on        date,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (id, user_id)
);

create table public.components (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bike_id           uuid not null,
  name              text not null,   -- 'Chain', 'Rear Tyre (GP5000 TT)', ...
  installed_on      date,
  base_distance_m   numeric(12,1) not null default 0,  -- wear already on it when installed
  limit_m           numeric(12,1),   -- replace-at distance; null = no distance limit
  note              text,
  retired_on        date,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  foreign key (bike_id, user_id) references public.bikes (id, user_id) on delete cascade
);
-- Wear = base_distance_m + distance of rides on bike_id since installed_on. Status is derived.

-- ── activities: completed rides/sessions from any source ─────────────────────

create table public.activities (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source             text not null check (source in ('zwift', 'garmin', 'strava', 'whoop', 'manual')),
  external_id        text,           -- id in the source system; makes re-syncs idempotent
  name               text,
  sport              text not null default 'cycling',
  sport_type         text,           -- 'ride' | 'virtual_ride' | ...
  start_time         timestamptz not null,
  date               date not null,  -- local date of start_time (profiles.timezone)
  moving_time_s      integer check (moving_time_s >= 0),
  elapsed_time_s     integer check (elapsed_time_s >= 0),
  distance_m         numeric(10,1) check (distance_m >= 0),
  elevation_gain_m   numeric(7,1),
  calories           integer,
  avg_cadence        integer,
  avg_hr             integer,
  max_hr             integer,
  avg_power          integer,
  normalized_power   integer,
  intensity_factor   numeric(4,3),
  tss                numeric(6,1),
  tss_estimated      boolean not null default true,
  bike_id            uuid,
  raw                jsonb,          -- original source payload, for re-processing later
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, source, external_id),
  foreign key (bike_id, user_id) references public.bikes (id, user_id) on delete set null (bike_id)
);

-- ── workouts: planned calendar items ──────────────────────────────────────────

create table public.workouts (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date                   date not null,
  kind                   text not null check (kind in ('bike', 'gym', 'plan')),  -- 'plan' = a non-training commitment
  name                   text not null,
  duration_min           integer check (duration_min >= 0),
  tss                    numeric(6,1),
  structure              jsonb,       -- bike: { blocks, intensityMode, ftpPct, ... }; gym: { blocks }
  skipped                boolean not null default false,
  completed_activity_id  uuid,        -- the ride that fulfilled this plan, once matched
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  foreign key (completed_activity_id, user_id) references public.activities (id, user_id) on delete set null (completed_activity_id)
);

-- ── schedule_days: the day's commitments that shape readiness and free time ──

create table public.schedule_days (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date        date not null,
  wake_time   time,
  bed_time    time,
  blocks      jsonb not null default '[]',  -- [{ type: 'work'|'school'|'social'|'family'|'other', label, start: 'HH:MM', end: 'HH:MM' }]
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, date)
);

-- ── recovery_days: daily recovery metrics per source (Whoop, Garmin, ...) ────

create table public.recovery_days (
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date               date not null,
  source             text not null check (source in ('whoop', 'garmin', 'manual')),
  recovery_score     integer check (recovery_score between 0 and 100),
  hrv_ms             integer,
  resting_hr         integer,
  sleep_hours        numeric(4,2),
  sleep_efficiency   integer,
  sleep_performance  integer,
  strain             numeric(4,1),
  wake_time          timestamptz,
  raw                jsonb,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  primary key (user_id, date, source)
);

-- ── Indexes: the date lookups the screens make, plus every foreign key ───────

create index races_user_date_idx       on public.races (user_id, date);
create index races_season_idx          on public.races (season_id, user_id);
create index seasons_user_idx          on public.seasons (user_id, start_date);
create index bikes_user_idx            on public.bikes (user_id);
create index components_bike_idx       on public.components (bike_id, user_id);
create index components_user_idx       on public.components (user_id);
create index activities_user_date_idx  on public.activities (user_id, date);
create index activities_bike_idx       on public.activities (bike_id, user_id);
create index workouts_user_date_idx    on public.workouts (user_id, date);
create index workouts_activity_idx     on public.workouts (completed_activity_id, user_id);

-- ── updated_at triggers ───────────────────────────────────────────────────────

do $$
declare t text;
begin
  foreach t in array array['profiles','seasons','races','bikes','components','activities','workouts','schedule_days','recovery_days'] loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end;
$$;

-- ── Row-level security: every table, own rows only ────────────────────────────

alter table public.profiles enable row level security;
create policy "own profile: read"   on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "own profile: update" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
-- No insert/delete policy: the sign-up trigger creates the row; deleting the auth user removes it.

do $$
declare t text;
begin
  foreach t in array array['seasons','races','bikes','components','activities','workouts','schedule_days','recovery_days'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "own rows: read"   on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "own rows: insert" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "own rows: update" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "own rows: delete" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end;
$$;
