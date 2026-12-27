-- CIQ-316: invite a friend into a group. The friend sees the invitation in Social and joins or
-- declines; nobody is added without saying yes. Members invite their own accepted friends.

create table public.group_invites (
  group_id   uuid not null references public.groups(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,  -- who's invited
  invited_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index group_invites_user_id_idx on public.group_invites (user_id);
create index group_invites_invited_by_idx on public.group_invites (invited_by);

alter table public.group_invites enable row level security;
revoke all on public.group_invites from anon, authenticated;
grant select, delete on public.group_invites to authenticated;

create policy "The invited rider and the inviter see an invitation" on public.group_invites
  for select to authenticated using ((select auth.uid()) in (user_id, invited_by));
create policy "Decline or take back an invitation" on public.group_invites
  for delete to authenticated using ((select auth.uid()) in (user_id, invited_by));

create function public.invite_to_group(gid uuid, target uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from public.group_members m where m.group_id = gid and m.user_id = me) then
    raise exception 'not a member';
  end if;
  if not exists (select 1 from public.friendships f where f.status = 'accepted'
      and ((f.user_id = me and f.friend_id = target) or (f.user_id = target and f.friend_id = me))) then
    raise exception 'not a friend';
  end if;
  if exists (select 1 from public.group_members m where m.group_id = gid and m.user_id = target) then return; end if;
  insert into public.group_invites (group_id, user_id, invited_by) values (gid, target, me)
    on conflict (group_id, user_id) do update set invited_by = excluded.invited_by, created_at = now();
end;
$$;

-- The caller's invitations, with what they need to decide: the group and who asked. One from
-- somebody no longer a friend (or blocked since) isn't shown.
create function public.my_group_invites()
returns table (group_id uuid, group_name text, first_name text, last_initial text, avatar_url text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.group_id, g.name, p.first_name, left(p.last_name, 1), p.avatar_url, i.created_at
  from public.group_invites i
  join public.groups g on g.id = i.group_id
  join public.profiles p on p.id = i.invited_by
  where i.user_id = (select auth.uid())
    and exists (select 1 from public.friendships f where f.status = 'accepted'
      and ((f.user_id = i.user_id and f.friend_id = i.invited_by) or (f.user_id = i.invited_by and f.friend_id = i.user_id)))
    and not exists (select 1 from public.group_members m where m.group_id = i.group_id and m.user_id = i.user_id)
  order by i.created_at desc
  limit 50;
$$;

create function public.accept_group_invite(gid uuid)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from public.my_group_invites() i where i.group_id = gid) then raise exception 'no invitation'; end if;
  if (select count(*) from public.group_members m where m.group_id = gid) >= 50 then raise exception 'group full'; end if;
  insert into public.group_members (group_id, user_id) values (gid, me) on conflict do nothing;
  delete from public.group_invites i where i.group_id = gid and i.user_id = me;
  return gid;
end;
$$;

revoke execute on function public.invite_to_group(uuid, uuid), public.my_group_invites(), public.accept_group_invite(uuid) from public, anon;
grant execute on function public.invite_to_group(uuid, uuid), public.my_group_invites(), public.accept_group_invite(uuid) to authenticated;
