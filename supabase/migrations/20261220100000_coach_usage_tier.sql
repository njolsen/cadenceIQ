-- CIQ-160: AI allowances and models by tier. Each coach_usage row records the rider's tier when
-- the call was made, so the owner sees spend per tier (Settings → Admin → AI spend). Rows from
-- before this stay null. Operational data, like the rest of coach_usage: no question or answer.
alter table public.coach_usage add column tier text check (tier in ('free', 'base', 'peak'));

