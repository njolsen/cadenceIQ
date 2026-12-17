-- CIQ-170: Oura Ring through Oura's API (OAuth, `daily` scope). Tokens in integration_tokens
-- (provider 'oura', encrypted like the others), days in recovery_days with source 'oura'
-- (readiness in recovery_score), and the nightly job's runs in sync_runs.
alter table public.integration_tokens drop constraint integration_tokens_provider_check;
alter table public.integration_tokens add constraint integration_tokens_provider_check
  check (provider in ('whoop', 'strava', 'google', 'garmin', 'apple', 'oura'));

alter table public.recovery_days drop constraint recovery_days_source_check;
alter table public.recovery_days add constraint recovery_days_source_check
  check (source in ('whoop', 'garmin', 'manual', 'apple', 'oura'));

alter table public.sync_runs drop constraint sync_runs_provider_check;
alter table public.sync_runs add constraint sync_runs_provider_check
  check (provider in ('whoop', 'strava', 'oura'));
