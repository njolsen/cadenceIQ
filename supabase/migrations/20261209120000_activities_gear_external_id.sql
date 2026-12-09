-- CIQ-12: Strava import.
-- gear_external_id: the bike the source says the ride was on (Strava gear id, e.g. 'b1234').
-- CIQ-22 maps it to bikes.id; until then it is kept as given.
alter table public.activities add column gear_external_id text;

-- Imports look up the newest activity per source to resume from there.
create index activities_user_source_start_idx on public.activities (user_id, source, start_time desc);
