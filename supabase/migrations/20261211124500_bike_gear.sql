-- CIQ-22: component wear from linked rides.
-- bikes.strava_gear_id exists since schema v1; make it one bike per Strava gear per rider.
create unique index bikes_user_strava_gear_key on public.bikes (user_id, strava_gear_id) where strava_gear_id is not null;

-- Indoor rides (trainer / Zwift) don't wear tyres or brakes.
alter table public.activities add column trainer boolean;

create index activities_user_gear_idx on public.activities (user_id, gear_external_id) where gear_external_id is not null;
