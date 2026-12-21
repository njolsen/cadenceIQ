-- CIQ-184: a target fitness (CTL) for the plan's goal race and the path to it, saved with the
-- plan: { startDate, startCtl, target, peakDate, raceDate, raceCtl } (src/lib/ctlPath.js).
-- Riders set it with the plan or later through the existing "own rows: update" policy.
alter table public.training_plans
  add column ctl_target jsonb,
  add constraint training_plans_ctl_target_object check (ctl_target is null or jsonb_typeof(ctl_target) = 'object');
