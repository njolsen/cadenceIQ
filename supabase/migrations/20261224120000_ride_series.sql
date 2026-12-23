-- CIQ-248: a ride's chart series (time, distance, elevation, speed, power, heart rate, cadence,
-- positions; at most 500 points, src/lib/rideSeries.js) for the ride page. Rides read from a
-- file only; a CadenceIQ ride's is made from its recording. Never Strava.
alter table public.activities add column series jsonb;
alter table public.activities add constraint activities_series_not_strava
  check (series is null or source <> 'strava');
alter table public.activities add constraint activities_series_size
  check (series is null or pg_column_size(series) < 200000);
