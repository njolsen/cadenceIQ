-- CIQ-10: each day's readiness inputs. Blocks, wake and bed were already here; add the
-- modifiers (stress, injury) and when the athlete logged the day, so a day's external
-- load score can be recomputed later from what was saved.

alter table public.schedule_days
  add column modifiers jsonb not null default '{}',  -- { stress: 'none'|'mild'|'moderate'|'severe', injury: 'none'|'minor'|'major' }
  add column logged_at timestamptz;                  -- set when the athlete taps "Log today's readiness"; null = not logged
