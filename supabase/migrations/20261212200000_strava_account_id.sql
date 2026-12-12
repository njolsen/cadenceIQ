-- CIQ-97: Strava webhook events name the athlete (owner_id), not our rider. Keep the
-- provider's account id with the tokens so an event maps to the rider(s) it's about.
-- Not unique: a second CadenceIQ account connecting the same Strava athlete still works,
-- and an event then applies to both.
alter table public.integration_tokens add column if not exists account_id text;
create index if not exists integration_tokens_provider_account_idx
  on public.integration_tokens (provider, account_id) where account_id is not null;
