-- CIQ-92: Build my plan's answers (goals, starting point, testing, time, life, health,
-- preferences), saved so the rider can come back and change them. Cleaned in the app
-- (lib/planIntake.js cleanIntake); null until first saved. Own rows only, as profiles already is.
alter table public.profiles add column coach_intake jsonb;
alter table public.profiles add constraint profiles_coach_intake_object
  check (coach_intake is null or (jsonb_typeof(coach_intake) = 'object' and pg_column_size(coach_intake) < 32768));
