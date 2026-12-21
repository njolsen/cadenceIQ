-- CIQ-221: a Rest day on the calendar, its own kind beside bike / gym / mobility / plan. Added
-- by Upload my plan when the rider unticks a day the plan rides on (one per week on that day,
-- with the plan's plan_id, so Remove plan takes them too); the rider can delete one.
alter table public.workouts drop constraint workouts_kind_check;
alter table public.workouts add constraint workouts_kind_check
  check (kind in ('bike', 'gym', 'mobility', 'plan', 'rest'));
