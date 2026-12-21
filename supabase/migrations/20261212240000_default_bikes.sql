-- CIQ-118: which bike a ride was on without Strava's gear id.
-- A bike can be the rider's default for outdoor rides and / or indoor rides (one of each per
-- rider); a ride with no chosen bike (activities.bike_id) and no Strava gear counts on it.
alter table public.bikes
  add column default_outdoor boolean not null default false,
  add column default_indoor  boolean not null default false;

create unique index bikes_user_default_outdoor_key on public.bikes (user_id) where default_outdoor;
create unique index bikes_user_default_indoor_key  on public.bikes (user_id) where default_indoor;

comment on column public.bikes.default_outdoor is 'Rides outdoors count on this bike unless a ride names another (CIQ-118)';
comment on column public.bikes.default_indoor  is 'Indoor / trainer rides count on this bike unless a ride names another (CIQ-118)';
comment on column public.activities.bike_id    is 'The bike the rider picked for this ride; wins over Strava gear and the default bikes (CIQ-118)';
