-- Social (CIQ-55): groups, their members, group events with RSVPs, and race results.
--
-- The one place riders see each other. What another member can see is exactly:
--   * a member's first name, last initial and photo, and their role (group_roster());
--   * the group's events and who is going (group_events, group_event_rsvps);
--   * a member's upcoming races, only if that member turned sharing on for that group
--     (group_shared_races()).
-- Never rides, health data, plans or anything else: those tables stay "own rows only".
--
-- Membership is checked by security definer helpers so the policies don't recurse. Joining
-- needs the group's invite code (join_group()); nobody can add someone else.

-- ── race results on the rider's own races ──────────────────────────────────────

alter table public.races
  add column result_place  integer check (result_place > 0),
  add column result_field  integer check (result_field > 0),
  add column result_time_s integer check (result_time_s >= 0),
  add column result_note   text    check (char_length(result_note) <= 300),
  add constraint races_result_place_in_field check (result_place is null or result_field is null or result_place <= result_field);

-- ── tables ────────────────────────────────────────────────────────────────────

create table public.groups (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade, -- the owner
  name        text not null check (char_length(btrim(name)) between 1 and 60),
  description text check (char_length(description) <= 500),
  invite_code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)
              check (invite_code ~ '^[0-9a-f]{12}$'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index groups_user_id_idx on public.groups (user_id);

create table public.group_members (
  group_id    uuid not null references public.groups (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  role        text not null default 'member' check (role in ('owner', 'member')),
  share_races boolean not null default false,
  joined_at   timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index group_members_user_id_idx on public.group_members (user_id);

create table public.group_events (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.groups (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade, -- who posted it
  title      text not null check (char_length(btrim(title)) between 1 and 80),
  kind       text not null default 'ride' check (kind in ('ride', 'race', 'social', 'other')),
  starts_at  timestamptz not null,
  location   text check (char_length(location) <= 120),
  details    text check (char_length(details) <= 1000),
  url        text check (url is null or (char_length(url) <= 500 and url ~ '^https://')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index group_events_group_id_idx on public.group_events (group_id, starts_at);
create index group_events_user_id_idx on public.group_events (user_id);

create table public.group_event_rsvps (
  event_id   uuid not null references public.group_events (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  status     text not null check (status in ('going', 'maybe')),
  updated_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index group_event_rsvps_user_id_idx on public.group_event_rsvps (user_id);

create trigger set_updated_at before update on public.groups
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.group_events
  for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.group_event_rsvps
  for each row execute function public.set_updated_at();

-- ── helpers (security definer: read membership without going through RLS) ───────

create function public.is_group_member(gid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members m
                 where m.group_id = gid and m.user_id = (select auth.uid()));
$$;

create function public.is_group_owner(gid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.groups g
                 where g.id = gid and g.user_id = (select auth.uid()));
$$;

create function public.can_see_event(eid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_events e
                 join public.group_members m on m.group_id = e.group_id
                 where e.id = eid and m.user_id = (select auth.uid()));
$$;

-- The owner is a member from the start.
create function public.add_group_owner()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.group_members (group_id, user_id, role) values (new.id, new.user_id, 'owner');
  return new;
end;
$$;
create trigger add_group_owner after insert on public.groups
  for each row execute function public.add_group_owner();

-- ── row-level security ─────────────────────────────────────────────────────────

alter table public.groups            enable row level security;
alter table public.group_members     enable row level security;
alter table public.group_events      enable row level security;
alter table public.group_event_rsvps enable row level security;

revoke all on public.groups, public.group_members, public.group_events, public.group_event_rsvps from anon, authenticated;
grant select, delete on public.groups to authenticated;
grant update (name, description) on public.groups to authenticated;
grant select, delete on public.group_members to authenticated;
grant update (share_races) on public.group_members to authenticated;
grant select, insert, delete on public.group_events to authenticated;
grant update (title, kind, starts_at, location, details, url) on public.group_events to authenticated;
grant select, insert, update, delete on public.group_event_rsvps to authenticated;

create policy "Members read their groups" on public.groups
  for select to authenticated using (public.is_group_member(id));
-- Groups are created with create_group() (it adds the owner as a member before returning).
create policy "Owners change their groups" on public.groups
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owners delete their groups" on public.groups
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Members see who is in their groups" on public.group_members
  for select to authenticated using (public.is_group_member(group_id));
create policy "Members change their own sharing" on public.group_members
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
-- Leave (not the owner: an owner deletes the group), or the owner removes someone else.
create policy "Members leave, owners remove" on public.group_members
  for delete to authenticated using (
    ((select auth.uid()) = user_id and role <> 'owner')
    or (public.is_group_owner(group_id) and (select auth.uid()) <> user_id));

create policy "Members read their groups' events" on public.group_events
  for select to authenticated using (public.is_group_member(group_id));
create policy "Members post events in their groups" on public.group_events
  for insert to authenticated with check ((select auth.uid()) = user_id and public.is_group_member(group_id));
create policy "Posters change their events" on public.group_events
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and public.is_group_member(group_id));
create policy "Posters and owners delete events" on public.group_events
  for delete to authenticated using ((select auth.uid()) = user_id or public.is_group_owner(group_id));

create policy "Members read RSVPs" on public.group_event_rsvps
  for select to authenticated using (public.can_see_event(event_id));
create policy "Members answer for themselves" on public.group_event_rsvps
  for insert to authenticated with check ((select auth.uid()) = user_id and public.can_see_event(event_id));
create policy "Members change their answer" on public.group_event_rsvps
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and public.can_see_event(event_id));
create policy "Members take back their answer" on public.group_event_rsvps
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ── functions riders call ─────────────────────────────────────────────────────

-- A new group owned by the caller, at most 10 each. Returns its id.
create function public.create_group(group_name text, group_description text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  me  uuid := (select auth.uid());
  gid uuid;
begin
  if me is null then raise exception 'not signed in'; end if;
  if (select count(*) from public.groups g where g.user_id = me) >= 10 then
    raise exception 'too many groups';
  end if;
  insert into public.groups (user_id, name, description)
  values (me, btrim(group_name), nullif(btrim(coalesce(group_description, '')), ''))
  returning id into gid;
  return gid;
end;
$$;

-- Join with an invite code. Returns the group's id (also when already a member).
-- 'invalid code' for anything that doesn't match, 'group full' at 50 members.
create function public.join_group(code text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  me  uuid := (select auth.uid());
  gid uuid;
begin
  if me is null then raise exception 'not signed in'; end if;
  select g.id into gid from public.groups g where g.invite_code = lower(btrim(code));
  if gid is null then raise exception 'invalid code'; end if;
  if exists (select 1 from public.group_members m where m.group_id = gid and m.user_id = me) then
    return gid;
  end if;
  if (select count(*) from public.group_members m where m.group_id = gid) >= 50 then
    raise exception 'group full';
  end if;
  insert into public.group_members (group_id, user_id) values (gid, me);
  return gid;
end;
$$;

-- A new invite code, so the old one stops working (owners only).
create function public.new_invite_code(gid uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  code text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
begin
  if not public.is_group_owner(gid) then raise exception 'not the owner'; end if;
  update public.groups set invite_code = code where id = gid;
  return code;
end;
$$;

-- Who is in a group: first name, last initial, photo, role. Members only; removed testers
-- (banned accounts) are left out.
create function public.group_roster(gid uuid)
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
    and public.is_group_member(gid)
    and (u.banned_until is null or u.banned_until < now())
  order by m.role desc, m.joined_at;
$$;

-- Upcoming races of the members who share them with this group. Members only.
create function public.group_shared_races(gid uuid)
returns table (user_id uuid, race_id uuid, name text, date date, priority text, event_type text, location text)
language sql stable security definer set search_path = '' as $$
  select r.user_id, r.id, r.name, r.date, r.priority, r.event_type, r.location
  from public.group_members m
  join public.races r on r.user_id = m.user_id
  where m.group_id = gid and m.share_races
    and public.is_group_member(gid)
    and r.date >= current_date
  order by r.date, r.name
  limit 200;
$$;

revoke execute on function public.is_group_member(uuid), public.is_group_owner(uuid), public.can_see_event(uuid),
  public.add_group_owner(), public.create_group(text, text), public.join_group(text), public.new_invite_code(uuid),
  public.group_roster(uuid), public.group_shared_races(uuid) from public, anon;
grant execute on function public.is_group_member(uuid), public.is_group_owner(uuid), public.can_see_event(uuid),
  public.create_group(text, text), public.join_group(text), public.new_invite_code(uuid),
  public.group_roster(uuid), public.group_shared_races(uuid) to authenticated;
