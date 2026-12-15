-- CIQ-131: a wearable's daily calories, kept with the day's recovery so Analytics → Health
-- reads saved days (any wearable) instead of asking Whoop live. Health data, like the rest
-- of the row; the wearable is the source of truth for calories.
alter table public.recovery_days
  add column calories integer check (calories between 0 and 20000);
