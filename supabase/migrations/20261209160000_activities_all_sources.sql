-- CIQ-66: every source's rides are saved to activities, and screens read them from there.
-- 'upload' = a .fit uploaded by hand (api/uploads.cjs); strain = Whoop's strain for a workout,
-- kept so a ride merged from several sources can still show it.
alter table public.activities drop constraint activities_source_check;
alter table public.activities add constraint activities_source_check
  check (source in ('zwift', 'garmin', 'strava', 'whoop', 'upload', 'manual'));

alter table public.activities add column strain numeric(4,1);
