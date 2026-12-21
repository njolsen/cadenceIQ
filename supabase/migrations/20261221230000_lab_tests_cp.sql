-- CIQ-218: My Lab keeps critical power tests too (kind 'cp': CP, W′ and the two efforts' power,
-- from CadenceIQ's 3 + 12 minute test or typed in).
alter table public.lab_tests drop constraint lab_tests_kind_check;
alter table public.lab_tests add constraint lab_tests_kind_check
  check (kind in ('lactate', 'vo2max', 'cp', 'rmr', 'dexa', 'other'));
