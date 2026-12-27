-- CIQ-315: while CadenceIQ is in beta, the riders suggested as friends are the beta testers.
-- A beta tester (a beta grant in force) and the owner see each other's first name, last initial
-- and photo (beta_riders()) and may send each other a request without sharing a group. Nothing
-- else changes: a friendship still has to be accepted, and a block works both ways. Once the beta
-- grants end, beta_riders() is empty for testers and requests go back to groups and friend links.

create function private.in_beta(who uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.entitlements e
                 where e.user_id = who and e.source = 'beta' and e.starts_at <= now() and (e.ends_at is null or e.ends_at > now()))
      or exists (select 1 from public.app_admins a where a.user_id = who);
$$;
revoke execute on function private.in_beta(uuid) from public, anon, authenticated;

-- The other beta testers, for the caller if they're one: never a removed rider, one without a
-- name, or anyone on either side of a block.
create function public.beta_riders()
returns table (user_id uuid, first_name text, last_initial text, avatar_url text)
language sql stable security definer set search_path = '' as $$
  select p.id, btrim(p.first_name), nullif(left(btrim(coalesce(p.last_name, '')), 1), ''), p.avatar_url
  from public.profiles p
  join auth.users u on u.id = p.id
  where private.in_beta((select auth.uid())) and private.in_beta(p.id)
    and p.id <> (select auth.uid())
    and nullif(btrim(p.first_name), '') is not null
    and (u.banned_until is null or u.banned_until < now())
    and not private.has_blocked(p.id, (select auth.uid()))
    and not private.has_blocked((select auth.uid()), p.id)
  order by 2, 3, 1
  limit 200;
$$;
revoke execute on function public.beta_riders() from public, anon;
grant execute on function public.beta_riders() to authenticated;

-- Ask to be friends: with an invite code, a member of a shared group, or (both in the beta)
-- another beta tester. If they had already asked, you're friends at once. → 'sent' | 'friends'
create or replace function public.request_friend(invite text default null, target uuid default null)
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
  elsif target is not null and (private.shares_group(me, target)
        or (private.in_beta(me) and private.in_beta(target) and not private.has_blocked(target, me))) then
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
