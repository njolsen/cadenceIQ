-- CIQ-211: the rider's own heart rate numbers, for heart rate zones in the ride view.
-- Health class, like weight: exported and deleted with the profile row.
alter table public.profiles
  add column threshold_hr smallint check (threshold_hr between 100 and 230),
  add column max_hr smallint check (max_hr between 100 and 230);

comment on column public.profiles.threshold_hr is 'Threshold heart rate (bpm) the rider entered; heart rate zones are worked out from it (CIQ-211).';
comment on column public.profiles.max_hr is 'Max heart rate (bpm) the rider entered; used for heart rate zones when there is no threshold (CIQ-211).';
