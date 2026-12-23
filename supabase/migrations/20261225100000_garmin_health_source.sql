-- CIQ-177: a Garmin watch can be the wearable that counts for health (its days are
-- recovery_days with source 'garmin', which the table already allows).
alter table public.profiles drop constraint if exists profiles_health_source_check;
alter table public.profiles
  add constraint profiles_health_source_check
  check (health_source in ('whoop', 'apple', 'oura', 'garmin', 'fitbit'));
