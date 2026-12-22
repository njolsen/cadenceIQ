-- CIQ-232: heart rate zones the rider sets by hand: the heart rates Z2, Z3, Z4 and Z5 start at.
-- Null = worked out from the threshold or max heart rate. Health class, like those two.
alter table public.profiles
  add column hr_zones smallint[] check (
    hr_zones is null or (
      array_ndims(hr_zones) = 1 and array_length(hr_zones, 1) = 4 and array_position(hr_zones, null) is null
      and hr_zones[1] >= 60 and hr_zones[4] <= 230
      and hr_zones[1] < hr_zones[2] and hr_zones[2] < hr_zones[3] and hr_zones[3] < hr_zones[4]
    )
  );

comment on column public.profiles.hr_zones is 'Heart rates (bpm) zones 2 to 5 start at, when the rider set their own zones (CIQ-232); null = worked out.';
