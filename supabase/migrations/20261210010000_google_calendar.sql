-- CIQ-20: Google Calendar (read-only). Its OAuth tokens live in integration_tokens like
-- Whoop's and Strava's (service key only). The nightly job doesn't sync it, so sync_runs
-- is unchanged.
alter table public.integration_tokens drop constraint integration_tokens_provider_check;
alter table public.integration_tokens add constraint integration_tokens_provider_check
  check (provider in ('whoop', 'strava', 'google'));

-- Today's calendar events become schedule blocks. What the rider removed stays removed:
-- { ignored: [event ids], syncedAt } | null.
alter table public.schedule_days
  add column calendar jsonb;
