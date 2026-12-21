-- CIQ-168: Apple Watch through an iPhone Shortcut. The rider's key lives in integration_tokens
-- (provider 'apple', account_id = the key's SHA-256; the key itself is never stored) and the
-- days in recovery_days with source 'apple'.
alter table public.integration_tokens drop constraint integration_tokens_provider_check;
alter table public.integration_tokens add constraint integration_tokens_provider_check
  check (provider in ('whoop', 'strava', 'google', 'garmin', 'apple'));

create unique index if not exists integration_tokens_apple_key_idx
  on public.integration_tokens (account_id) where provider = 'apple';

alter table public.recovery_days drop constraint recovery_days_source_check;
alter table public.recovery_days add constraint recovery_days_source_check
  check (source in ('whoop', 'garmin', 'manual', 'apple'));
