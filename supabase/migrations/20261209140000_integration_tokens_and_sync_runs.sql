-- CIQ-14: OAuth tokens in the database for the local server and the nightly sync job,
-- plus a log of sync runs.

-- ── integration_tokens: Whoop / Strava OAuth tokens, one row per user per provider ──
-- Only the service key (local server, GitHub Actions job) may touch this table: RLS is on
-- with no policies, and the browser roles have no grants at all. Whoop rotates its refresh
-- token on every refresh, so this row is the one place the token lives; writers update it
-- only if refresh_token is still the one they refreshed from.
create table public.integration_tokens (
  user_id        uuid not null references auth.users (id) on delete cascade,
  provider       text not null check (provider in ('whoop', 'strava')),
  access_token   text not null,
  refresh_token  text not null,
  expires_at     timestamptz not null,
  profile        jsonb,          -- display name from the provider ({ first_name, last_name })
  connected_at   timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  primary key (user_id, provider)
);

alter table public.integration_tokens enable row level security;
revoke all on public.integration_tokens from public, anon, authenticated;

-- ── sync_runs: one row per provider per run of the sync job ─────────────────────
-- Riders can read their own runs (e.g. "last synced"); only the job writes.
create table public.sync_runs (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  provider     text not null check (provider in ('whoop', 'strava')),
  started_at   timestamptz not null default now(),
  finished_at  timestamptz,
  status       text not null check (status in ('ok', 'error')),
  since        date,           -- first date fetched
  saved        integer,        -- rows upserted
  error        text            -- short message only, never upstream bodies
);

create index sync_runs_user_provider_idx on public.sync_runs (user_id, provider, started_at desc);

alter table public.sync_runs enable row level security;
revoke all on public.sync_runs from public, anon, authenticated;
grant select on public.sync_runs to authenticated;

create policy "own sync runs: read" on public.sync_runs
  for select to authenticated using ((select auth.uid()) = user_id);
