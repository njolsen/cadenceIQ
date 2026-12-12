-- CIQ-39: the official Garmin Connect API.
-- Garmin tokens live in integration_tokens like the others (service key only); account_id is
-- Garmin's user id, which push notifications name the rider by.
alter table public.integration_tokens drop constraint integration_tokens_provider_check;
alter table public.integration_tokens add constraint integration_tokens_provider_check
  check (provider in ('whoop', 'strava', 'google', 'garmin'));

-- One Garmin account belongs to one rider (pushes are matched by it).
create unique index integration_tokens_garmin_account
  on public.integration_tokens (account_id) where provider = 'garmin' and account_id is not null;

-- The recording device's model ('Edge 840'): Garmin's brand rules say rides from a Garmin
-- device are labelled "Garmin <device model>".
alter table public.activities add column device text check (char_length(device) <= 80);
