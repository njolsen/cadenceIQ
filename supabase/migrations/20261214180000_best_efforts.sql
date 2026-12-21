-- CIQ-146: a ride's best 1 / 5 / 8 / 20-minute power, and its two best 8-minute efforts that
-- don't overlap, kept from its power samples (.fit files, Garmin activity details) by
-- src/lib/bestEfforts.js. Shape: { "60": W, "300": W, "480": W, "1200": W, "480x2": [W, W] }.
-- Never on Strava rows: no streams are read from Strava. Covered by the activities table's
-- own-rows RLS, the data export (activities) and account deletion (cascade).
alter table public.activities add column best_efforts jsonb;

alter table public.activities add constraint activities_best_efforts_shape
  check (best_efforts is null or (jsonb_typeof(best_efforts) = 'object' and source <> 'strava' and pg_column_size(best_efforts) < 1024));
