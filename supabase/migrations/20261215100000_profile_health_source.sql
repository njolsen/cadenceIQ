-- CIQ-166: which connected wearable counts for health when a rider has two (recovery, HRV,
-- sleep, calories come from one wearable, never a mix). Null = the first connected one.
alter table public.profiles
  add column if not exists health_source text
  check (health_source in ('whoop', 'apple', 'oura', 'fitbit'));

comment on column public.profiles.health_source is 'The wearable picked to count for health when two are connected (CIQ-166); null = the first connected';
