-- CIQ-153: chat questions start on the small model; when one is handed over to the bigger
-- model, why (asked: the small model handed it over; long: more than six weeks of data; plan:
-- a plan change; race: a race strategy). Null = the small model answered, or not a chat row.
-- A reason code only, never the question.
alter table public.coach_usage
  add column handover text check (handover in ('asked', 'long', 'plan', 'race'));
