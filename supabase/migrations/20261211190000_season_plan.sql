-- CIQ-36: the season plan's settings and per-week edits. The blocks and weekly targets are
-- computed in the app from the season and its races (seasonPlan.js), so only what the rider
-- chose is stored: { weeklyTss, buildWeeks, peakWeeks, taperWeeks, overrides: { 'YYYY-MM-DD': tss } }.
alter table public.seasons add column plan jsonb not null default '{}'::jsonb;
