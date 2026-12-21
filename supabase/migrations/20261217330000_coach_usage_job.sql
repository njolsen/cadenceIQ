-- CIQ-151: which AI job each coach_usage row was for, so the owner sees this month's spend by
-- job (Settings → Beta testers). Earlier rows are filled in from their lookups: 'story', 'review',
-- 'read_plan' / 'build_plan', and anything else was the chat.
alter table public.coach_usage add column job text;

update public.coach_usage set job = case
  when 'story' = any(lookups) then 'story'
  when 'review' = any(lookups) then 'review'
  when 'read_plan' = any(lookups) then 'plan_read'
  when 'build_plan' = any(lookups) then 'plan_build'
  else 'chat'
end;

alter table public.coach_usage
  alter column job set not null,
  add constraint coach_usage_job_check check (job in ('chat', 'story', 'review', 'plan_read', 'plan_build'));
