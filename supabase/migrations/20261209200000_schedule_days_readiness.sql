-- CIQ-19: what the Overview showed for a logged day, so the readiness journal keeps the
-- advice as it was given even if the scoring changes later. Written by the app when the
-- day is logged (and again if the score changes that day, e.g. Whoop recovery arrives).
-- { score, partial, recovery, external, availHours, rec: { kind, label } }; null = not logged.
alter table public.schedule_days
  add column readiness jsonb;
