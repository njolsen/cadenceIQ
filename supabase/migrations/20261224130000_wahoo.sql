-- Wahoo (CIQ-149): tokens in integration_tokens (provider 'wahoo', account_id = Wahoo's user id),
-- rides in activities (source 'wahoo'), the nightly job's runs in sync_runs.

alter table public.integration_tokens drop constraint integration_tokens_provider_check;
alter table public.integration_tokens add constraint integration_tokens_provider_check
  check (provider in ('whoop', 'strava', 'google', 'garmin', 'apple', 'oura', 'wahoo'));

alter table public.activities drop constraint activities_source_check;
alter table public.activities add constraint activities_source_check
  check (source in ('zwift', 'garmin', 'strava', 'whoop', 'upload', 'manual', 'cadenceiq', 'wahoo'));

alter table public.sync_runs drop constraint sync_runs_provider_check;
alter table public.sync_runs add constraint sync_runs_provider_check
  check (provider in ('whoop', 'strava', 'oura', 'wahoo'));

-- One Wahoo account belongs to one rider (the webhook is matched by it).
create unique index integration_tokens_wahoo_account
  on public.integration_tokens (account_id) where provider = 'wahoo' and account_id is not null;
