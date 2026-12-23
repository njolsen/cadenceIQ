-- CIQ-247: where an outdoor ride went, as an encoded polyline (src/lib/route.js), simplified to
-- at most 500 points. Read from the rider's own files and Garmin Connect, never from Strava.
alter table public.activities
  add column route text check (route is null or length(route) <= 20000),
  add constraint activities_route_not_strava check (route is null or source <> 'strava');

comment on column public.activities.route is 'The ride''s route as an encoded polyline (CIQ-247). Location data: shown only to the rider.';
