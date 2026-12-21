-- CIQ-130: workouts.skipped was never read or written (the calendar's Skip only applied to
-- the empty TRAINING_PLAN, now removed). Every row was false when it was dropped.
alter table public.workouts drop column if exists skipped;
