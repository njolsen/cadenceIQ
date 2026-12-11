-- CIQ-30: first-run onboarding. The Athlete page's "Getting started" checklist remembers the
-- steps a rider skipped and when they hid it: { skipped: ['whoop', ...], hiddenAt: iso }.
-- Whether a step is done is never stored: it's read from the rider's data each time.
alter table public.profiles add column onboarding jsonb not null default '{}'::jsonb;
