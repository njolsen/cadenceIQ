-- CIQ-274: the AI wording of the day (CIQ-71) was removed in CIQ-264 and nothing reads or
-- writes schedule_days.ai_story any more, so the column goes (data minimisation). No row held
-- a value when it was dropped (checked 2026-12-24).
alter table public.schedule_days drop column if exists ai_story;
