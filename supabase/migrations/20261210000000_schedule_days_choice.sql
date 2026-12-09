-- CIQ-79: which of the Overview's three options the rider picked for the day, so the
-- readiness journal judges the day against the pick (the balanced option when none).
-- { option: 'conservative' | 'balanced' | 'ambitious', kind, label, minutes, tss, zones,
--   workoutId: the calendar workout it added | null, at }; null = nothing picked.
alter table public.schedule_days
  add column choice jsonb;
