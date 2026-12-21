-- CIQ-214: PT and mobility sessions on the calendar (stretching, mobility, physical therapy),
-- their own kind beside bike / gym / plan. Gym and mobility items are ticked off by the
-- rider; the tick lives in `structure` with the item's other details (done: true).
alter table public.workouts drop constraint workouts_kind_check;
alter table public.workouts add constraint workouts_kind_check
  check (kind in ('bike', 'gym', 'mobility', 'plan'));
