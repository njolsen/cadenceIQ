-- CIQ-85: training plans. A plan is its name, start date, goal race and source file, plus
-- its structure: phases over week ranges and a TSS target per week. Its sessions are ordinary
-- planned workouts (workouts rows) linked by plan_id, so the calendar, Overview and journal
-- treat them like any other workout. One active plan per rider.

-- The goal race is referenced by (id, user_id), like every child row, so a plan can't point at
-- another rider's race.
alter table public.races
  add constraint races_id_user_id_key unique (id, user_id);

create table public.training_plans (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 120),
  start_date    date not null,                 -- the first day of week 1
  weeks_count   integer not null check (weeks_count between 1 and 104),
  goal_race_id  uuid,
  source_file   text check (char_length(source_file) <= 255),  -- the uploaded file's name (CIQ-87)
  phases        jsonb not null default '[]',   -- [{ name, startWeek, endWeek, focus }]
  weeks         jsonb not null default '[]',   -- [{ week, tssTarget, note }]
  active        boolean not null default true,
  removed_on    date,                          -- set by remove_training_plan()
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, user_id),
  check (jsonb_typeof(phases) = 'array' and jsonb_typeof(weeks) = 'array'),
  foreign key (goal_race_id, user_id) references public.races (id, user_id) on delete set null (goal_race_id)
);

create unique index training_plans_one_active_idx on public.training_plans (user_id) where active;
create index training_plans_goal_race_idx on public.training_plans (goal_race_id, user_id);

create trigger set_updated_at before update on public.training_plans
  for each row execute function public.set_updated_at();

alter table public.training_plans enable row level security;
create policy "own rows: read"   on public.training_plans for select to authenticated using ((select auth.uid()) = user_id);
create policy "own rows: insert" on public.training_plans for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own rows: update" on public.training_plans for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own rows: delete" on public.training_plans for delete to authenticated using ((select auth.uid()) = user_id);

-- Plan sessions: a workout from a plan, and whether it is one of the week's key sessions.
alter table public.workouts
  add column plan_id     uuid,
  add column key_session boolean not null default false,
  add foreign key (plan_id, user_id) references public.training_plans (id, user_id) on delete set null (plan_id);

create index workouts_plan_idx on public.workouts (plan_id, user_id);

-- create_training_plan(plan, sessions): the plan and all its sessions in one transaction.
-- plan: { name, start_date, weeks_count, goal_race_id, source_file, phases, weeks };
-- sessions: [{ date, kind, name, duration_min, tss, structure, key_session }].
-- Runs as the caller (security invoker), so row-level security applies to every row.
create function public.create_training_plan(plan jsonb, sessions jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_id uuid;
begin
  insert into public.training_plans (name, start_date, weeks_count, goal_race_id, source_file, phases, weeks)
  values (
    plan->>'name',
    (plan->>'start_date')::date,
    (plan->>'weeks_count')::integer,
    nullif(plan->>'goal_race_id', '')::uuid,
    plan->>'source_file',
    coalesce(plan->'phases', '[]'::jsonb),
    coalesce(plan->'weeks', '[]'::jsonb)
  )
  returning id into new_id;

  insert into public.workouts (date, kind, name, duration_min, tss, structure, plan_id, key_session)
  select (s->>'date')::date, s->>'kind', s->>'name', (s->>'duration_min')::integer, (s->>'tss')::numeric,
         s->'structure', new_id, coalesce((s->>'key_session')::boolean, false)
  from jsonb_array_elements(coalesce(sessions, '[]'::jsonb)) as s;

  return new_id;
end;
$$;

-- remove_training_plan(plan_id, from_date): deletes the plan's sessions on or after from_date
-- (today, in the rider's time zone) and retires the plan, in one step. Past sessions stay on
-- the calendar, still linked to the plan.
create function public.remove_training_plan(target uuid, from_date date)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  removed integer;
begin
  delete from public.workouts where plan_id = target and date >= from_date;
  get diagnostics removed = row_count;
  update public.training_plans set active = false, removed_on = from_date where id = target;
  if not found then
    raise exception 'No such plan';
  end if;
  return removed;
end;
$$;

revoke execute on function public.create_training_plan(jsonb, jsonb) from public, anon;
revoke execute on function public.remove_training_plan(uuid, date) from public, anon;
grant execute on function public.create_training_plan(jsonb, jsonb) to authenticated;
grant execute on function public.remove_training_plan(uuid, date) to authenticated;
