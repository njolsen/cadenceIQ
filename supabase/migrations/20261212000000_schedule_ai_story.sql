-- CIQ-71: the coach's wording for a day's Overview ('So today' + the Coach's take), written
-- once by the server (service key) while the coach is on, with the facts it was written from,
-- so a reload never asks Claude again. Riders read it with the rest of their own row (RLS).
alter table public.schedule_days add column if not exists ai_story jsonb;

comment on column public.schedule_days.ai_story is
  'CIQ-71: { today, take, why, facts, model, at } from the AI coach; never holds ride data';
