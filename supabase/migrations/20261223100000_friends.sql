-- CIQ-253: friends, outside groups.
--
-- What a friend can see of a rider is exactly: first name, last initial and photo
-- (friends_list()). Rides shared with friends come with CIQ-125.
--   * A friendship starts as a request the other rider accepts: from a shared group's member
--     list, or from the rider's own invite link. Nobody can search for riders.
--   * Either side can decline, cancel or unfriend (delete the row).
--   * Blocking ends the friendship and hides the blocker's name (outside shared groups' member
--     lists and events), races and rides from the blocked rider. It never says "you're blocked".
-- Riders write only through the functions below; the tables are read / delete only.

create table public.friendships (
  user_id     uuid not null references auth.users (id) on delete cascade, -- who asked
  friend_id   uuid not null references auth.users (id) on delete cascade, -- who was asked
  status      text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at  timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);
create unique index friendships_pair_idx on public.friendships (least(user_id, friend_id), greatest(user_id, friend_id));
create index friendships_friend_id_idx on public.friendships (friend_id);

create table public.rider_blocks (
  user_id    uuid not null references auth.users (id) on delete cascade, -- who blocked
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, blocked_id),
  check (user_id <> blocked_id)
);
create index rider_blocks_blocked_id_idx on public.rider_blocks (blocked_id);

create table public.friend_codes (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  code       text not null unique check (code ~ '^[0-9a-f]{12}$'),
  created_at timestamptz not null default now()
);

alter table public.friendships  enable row level security;
alter table public.rider_blocks enable row level security;
alter table public.friend_codes enable row level security;
revoke all on public.friendships, public.rider_blocks, public.friend_codes from anon, authenticated;
grant select, delete on public.friendships, public.rider_blocks to authenticated;
grant select on public.friend_codes to authenticated;

create policy "Riders read their friendships" on public.friendships
  for select to authenticated using ((select auth.uid()) in (user_id, friend_id));
create policy "Either side ends a friendship" on public.friendships
  for delete to authenticated using ((select auth.uid()) in (user_id, friend_id));
create policy "Riders read their blocks" on public.rider_blocks
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Riders unblock" on public.rider_blocks
  for delete to authenticated using ((select auth.uid()) = user_id);
create policy "Riders read their invite code" on public.friend_codes
  for select to authenticated using ((select auth.uid()) = user_id);

-- ── helpers ───────────────────────────────────────────────────────────────────

create function private.has_blocked(blocker uuid, other uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.rider_blocks b where b.user_id = blocker and b.blocked_id = other);
$$;

create function private.shares_group(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members x
                 join public.group_members y on y.group_id = x.group_id
                 where x.user_id = a and y.user_id = b);
$$;

revoke execute on function private.has_blocked(uuid, uuid), private.shares_group(uuid, uuid) from public, anon, authenticated;

-- ── functions riders call ─────────────────────────────────────────────────────

-- The caller's invite code, made on first use. fresh: a new one, so old links stop working.
create function public.friend_code(fresh boolean default false)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  c  text;
begin
  if me is null then raise exception 'not signed in'; end if;
  select f.code into c from public.friend_codes f where f.user_id = me;
  if c is null or fresh then
    c := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
    insert into public.friend_codes (user_id, code) values (me, c)
      on conflict (user_id) do update set code = excluded.code, created_at = now();
  end if;
  return c;
end;
$$;

-- Whose invite link this is. Nothing for an unknown code, or when the owner blocked the caller.
create function public.friend_preview(invite text)
returns table (first_name text, last_initial text, avatar_url text, is_me boolean)
language sql stable security definer set search_path = '' as $$
  select nullif(btrim(p.first_name), ''), nullif(left(btrim(coalesce(p.last_name, '')), 1), ''), p.avatar_url,
         f.user_id = (select auth.uid())
  from public.friend_codes f
  join public.profiles p on p.id = f.user_id
  join auth.users u on u.id = f.user_id
  where f.code = lower(btrim(invite)) and (select auth.uid()) is not null
    and not private.has_blocked(f.user_id, (select auth.uid()))
    and (u.banned_until is null or u.banned_until < now());
$$;

-- Ask to be friends: with an invite code, or a member of a shared group (target). If they had
-- already asked, you're friends at once. → 'sent' | 'friends'
create function public.request_friend(invite text default null, target uuid default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  me    uuid := (select auth.uid());
  other uuid;
  found record;
begin
  if me is null then raise exception 'not signed in'; end if;
  if invite is not null then
    select f.user_id into other from public.friend_codes f
      where f.code = lower(btrim(invite)) and not private.has_blocked(f.user_id, me);
    if other is null then raise exception 'invalid code'; end if;
  elsif target is not null and private.shares_group(me, target) then
    other := target;
  else
    raise exception 'not in a group together';
  end if;
  if other = me then raise exception 'that is you'; end if;
  if private.has_blocked(me, other) then raise exception 'unblock them first'; end if;

  select * into found from public.friendships f
    where least(f.user_id, f.friend_id) = least(me, other) and greatest(f.user_id, f.friend_id) = greatest(me, other);
  if found.status = 'accepted' then return 'friends'; end if;
  if found.user_id = other then
    update public.friendships set status = 'accepted', accepted_at = now() where user_id = other and friend_id = me;
    return 'friends';
  end if;
  if found.user_id = me then return 'sent'; end if;
  if (select count(*) from public.friendships f where me in (f.user_id, f.friend_id)) >= 200 then
    raise exception 'too many friends';
  end if;
  insert into public.friendships (user_id, friend_id) values (me, other) on conflict do nothing;
  return 'sent';
end;
$$;

create function public.accept_friend(requester uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not signed in'; end if;
  if private.has_blocked(me, requester) then raise exception 'unblock them first'; end if;
  update public.friendships set status = 'accepted', accepted_at = now()
    where user_id = requester and friend_id = me and status = 'pending';
  if not found then raise exception 'no request'; end if;
end;
$$;

-- Block someone you know here: a friend, a request either way, or a member of a shared group.
create function public.block_rider(target uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not signed in'; end if;
  if target = me then raise exception 'that is you'; end if;
  if not private.shares_group(me, target) and not exists (
       select 1 from public.friendships f
       where (f.user_id = me and f.friend_id = target) or (f.user_id = target and f.friend_id = me)) then
    raise exception 'no such rider';
  end if;
  insert into public.rider_blocks (user_id, blocked_id) values (me, target) on conflict do nothing;
  delete from public.friendships f
    where (f.user_id = me and f.friend_id = target) or (f.user_id = target and f.friend_id = me);
end;
$$;

-- Friends, requests both ways and the riders you blocked: first name, last initial and photo.
create function public.friends_list()
returns table (user_id uuid, first_name text, last_initial text, avatar_url text, state text, since timestamptz)
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as id),
  links as (
    select case when f.user_id = me.id then f.friend_id else f.user_id end as other,
           case when f.status = 'accepted' then 'friend' when f.user_id = me.id then 'outgoing' else 'incoming' end as state,
           coalesce(f.accepted_at, f.created_at) as since
    from public.friendships f, me
    where me.id in (f.user_id, f.friend_id)
      and not private.has_blocked(me.id, case when f.user_id = me.id then f.friend_id else f.user_id end)
    union all
    select b.blocked_id, 'blocked', b.created_at from public.rider_blocks b, me where b.user_id = me.id
  )
  select l.other, nullif(btrim(p.first_name), ''), nullif(left(btrim(coalesce(p.last_name, '')), 1), ''),
         p.avatar_url, l.state, l.since
  from links l
  join public.profiles p on p.id = l.other
  join auth.users u on u.id = l.other
  where u.banned_until is null or u.banned_until < now()
  order by l.since desc;
$$;

revoke execute on function public.friend_code(boolean), public.friend_preview(text), public.request_friend(text, uuid),
  public.accept_friend(uuid), public.block_rider(uuid), public.friends_list() from public, anon;
grant execute on function public.friend_code(boolean), public.friend_preview(text), public.request_friend(text, uuid),
  public.accept_friend(uuid), public.block_rider(uuid), public.friends_list() to authenticated;

-- ── blocking also hides shared races and rides in groups ──────────────────────

create or replace function public.group_shared_races(gid uuid)
returns table (user_id uuid, race_id uuid, name text, date date, priority text, event_type text, location text)
language sql stable security definer set search_path = '' as $$
  select r.user_id, r.id, r.name, r.date, r.priority, r.event_type, r.location
  from public.group_members m
  join public.races r on r.user_id = m.user_id
  where m.group_id = gid and m.share_races
    and private.is_group_member(gid)
    and r.date >= current_date
    and not private.has_blocked(r.user_id, (select auth.uid()))
  order by r.date, r.name
  limit 200;
$$;

create or replace function public.group_feed(gid uuid default null)
returns table (item_key text, kind text, group_id uuid, group_name text, user_id uuid, first_name text,
               last_initial text, avatar_url text, at timestamptz, detail jsonb)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select m.group_id from public.group_members m
    where m.user_id = (select auth.uid()) and (gid is null or m.group_id = gid)
  ),
  items as (
    -- an event posted
    select 'event:' || e.id as item_key, 'event' as kind, e.group_id, e.user_id, e.created_at as at,
           jsonb_build_object('title', e.title, 'eventKind', e.kind, 'startsAt', e.starts_at) as detail
    from public.group_events e join mine on mine.group_id = e.group_id
    where e.created_at > now() - interval '30 days'
    union all
    -- someone going (or maybe going) to an event
    select 'rsvp:' || r.event_id || ':' || r.user_id, 'rsvp', e.group_id, r.user_id, r.updated_at,
           jsonb_build_object('title', e.title, 'status', r.status, 'startsAt', e.starts_at, 'eventId', e.id)
    from public.group_event_rsvps r
    join public.group_events e on e.id = r.event_id
    join mine on mine.group_id = e.group_id
    where r.updated_at > now() - interval '30 days' and r.user_id <> e.user_id
    union all
    -- a race added by a member who shares races with this group
    select 'race:' || ra.id, 'race', m.group_id, ra.user_id, ra.created_at,
           jsonb_build_object('name', ra.name, 'date', ra.date, 'priority', ra.priority)
    from public.group_members m
    join mine on mine.group_id = m.group_id
    join public.races ra on ra.user_id = m.user_id
    where m.share_races and ra.created_at > now() - interval '30 days' and ra.date >= current_date
    union all
    -- a finished ride of a member who shares rides with this group, since they turned it on
    select 'ride:' || a.id, 'ride', m.group_id, a.user_id, a.start_time,
           jsonb_build_object('movingS', a.moving_time_s, 'distanceM', a.distance_m,
                              'climbM', a.elevation_gain_m, 'indoor', coalesce(a.trainer, a.sport_type = 'virtual_ride'))
    from public.group_members m
    join mine on mine.group_id = m.group_id
    join public.activities a on a.user_id = m.user_id
    where m.share_rides and m.share_rides_since is not null
      and a.start_time >= m.share_rides_since
      and a.start_time > now() - interval '30 days'
      and a.source in ('zwift', 'upload', 'manual', 'cadenceiq')
      and a.sport = 'cycling'
  )
  select i.item_key, i.kind, i.group_id, g.name, i.user_id,
         nullif(btrim(p.first_name), ''), nullif(left(btrim(coalesce(p.last_name, '')), 1), ''), p.avatar_url,
         i.at, i.detail
  from items i
  join public.groups g on g.id = i.group_id
  join public.profiles p on p.id = i.user_id
  join auth.users u on u.id = i.user_id
  where (u.banned_until is null or u.banned_until < now())
    and not (i.kind in ('race', 'ride') and private.has_blocked(i.user_id, (select auth.uid())))
    and exists (select 1 from public.group_members still where still.group_id = i.group_id and still.user_id = i.user_id)
  order by i.at desc
  limit 150;
$$;
