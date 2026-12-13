-- CIQ-55, after the advisor: the membership helpers and the owner trigger aren't for riders to
-- call through the API, so they move to a schema the API doesn't expose. The policies still
-- call them (authenticated keeps execute and usage, which the API can't reach).
-- create_group, join_group, new_invite_code, group_roster and group_shared_races stay in public
-- on purpose: they are the API riders call, and each checks the caller itself.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

alter function public.is_group_member(uuid) set schema private;
alter function public.is_group_owner(uuid)  set schema private;
alter function public.can_see_event(uuid)   set schema private;
alter function public.add_group_owner()     set schema private;

revoke execute on function private.add_group_owner() from public, anon, authenticated;
revoke execute on function private.is_group_member(uuid), private.is_group_owner(uuid), private.can_see_event(uuid) from public, anon;

-- The functions riders call refer to the helpers by name; point them at the new schema.
create or replace function public.new_invite_code(gid uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  code text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
begin
  if not private.is_group_owner(gid) then raise exception 'not the owner'; end if;
  update public.groups set invite_code = code where id = gid;
  return code;
end;
$$;

create or replace function public.group_roster(gid uuid)
returns table (user_id uuid, first_name text, last_initial text, avatar_url text, role text, share_races boolean, joined_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.user_id,
         nullif(btrim(p.first_name), ''),
         nullif(left(btrim(coalesce(p.last_name, '')), 1), ''),
         p.avatar_url, m.role, m.share_races, m.joined_at
  from public.group_members m
  join public.profiles p on p.id = m.user_id
  join auth.users u on u.id = m.user_id
  where m.group_id = gid
    and private.is_group_member(gid)
    and (u.banned_until is null or u.banned_until < now())
  order by m.role desc, m.joined_at;
$$;

create or replace function public.group_shared_races(gid uuid)
returns table (user_id uuid, race_id uuid, name text, date date, priority text, event_type text, location text)
language sql stable security definer set search_path = '' as $$
  select r.user_id, r.id, r.name, r.date, r.priority, r.event_type, r.location
  from public.group_members m
  join public.races r on r.user_id = m.user_id
  where m.group_id = gid and m.share_races
    and private.is_group_member(gid)
    and r.date >= current_date
  order by r.date, r.name
  limit 200;
$$;
