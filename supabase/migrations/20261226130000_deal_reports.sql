-- CIQ-277: report a deal, and remove reported ones.
-- A rider reports a deal they can see (not their own) with a reason, once per deal. The poster
-- never learns who reported it: riders read only their own reports, and the owner's queue shows
-- counts, reasons and notes, never reporters. A deal with 3+ reports since the owner last looked
-- is held (hidden from everyone but its poster) until the owner keeps or removes it. A removed
-- deal disappears for everyone but its poster, who sees why and can only delete it.

alter table public.deals
  add column removed_at     timestamptz,
  add column removed_reason text check (removed_reason in ('scam', 'stolen', 'spam', 'offensive', 'other')),
  add column reviewed_at    timestamptz;   -- the owner last kept it; reports before this no longer count

create table public.deal_reports (
  id         uuid primary key default gen_random_uuid(),
  deal_id    uuid not null references public.deals (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  reason     text not null check (reason in ('scam', 'stolen', 'spam', 'offensive', 'other')),
  note       text check (length(note) <= 300),
  created_at timestamptz not null default now(),
  unique (deal_id, user_id)
);
create index deal_reports_user_idx on public.deal_reports (user_id);

-- At most 20 reports a day per rider, so reporting can't be used to flood the owner's queue.
create function private.deal_reports_guard() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.deal_reports r where r.user_id = new.user_id and r.created_at > now() - interval '1 day') >= 20 then
    raise exception 'report_limit' using errcode = 'P0001', hint = 'At most 20 reports a day';
  end if;
  return new;
end $$;
revoke execute on function private.deal_reports_guard() from public, anon, authenticated;
create trigger deal_reports_guard before insert on public.deal_reports for each row execute function private.deal_reports_guard();

alter table public.deal_reports enable row level security;
revoke all on public.deal_reports from anon, authenticated;
grant select, delete on public.deal_reports to authenticated;
grant insert (deal_id, reason, note) on public.deal_reports to authenticated;

create policy "Riders read their own reports" on public.deal_reports for select to authenticated
  using ((select auth.uid()) = user_id);
-- Only a deal the rider can see (the deals policy applies inside the subquery), never their own.
create policy "Riders report deals they can see" on public.deal_reports for insert to authenticated
  with check ((select auth.uid()) = user_id
              and exists (select 1 from public.deals d where d.id = deal_id and d.user_id <> (select auth.uid())));
create policy "Riders take back their own reports" on public.deal_reports for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Held: 3 or more reports since the owner last kept it.
create function private.deal_held(target uuid, reviewed timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.deal_reports r
          where r.deal_id = target and r.created_at > coalesce(reviewed, '-infinity'::timestamptz)) >= 3;
$$;
revoke execute on function private.deal_held(uuid, timestamptz) from public, anon;
grant execute on function private.deal_held(uuid, timestamptz) to authenticated;

drop policy "Riders read deals they may see" on public.deals;
create policy "Riders read deals they may see" on public.deals for select to authenticated
  using ((select auth.uid()) = user_id
         or (status = 'active' and expires_at > now() and removed_at is null
             and private.can_see_deal(user_id, audience) and not private.deal_held(id, reviewed_at)));

create or replace function public.deal_riders(ids uuid[])
returns table (user_id uuid, first_name text, last_initial text, avatar_url text)
language sql stable security definer set search_path = '' as $$
  select distinct p.id,
         nullif(btrim(p.first_name), ''), nullif(left(btrim(coalesce(p.last_name, '')), 1), ''), p.avatar_url
  from public.deals d
  join public.profiles p on p.id = d.user_id
  where d.id = any(ids[1:200])
    and (d.user_id = (select auth.uid())
         or (d.status = 'active' and d.expires_at > now() and d.removed_at is null
             and private.can_see_deal(d.user_id, d.audience) and not private.deal_held(d.id, d.reviewed_at)));
$$;

-- A removed deal stays removed: its poster can delete it but not edit, renew or relist it.
create or replace function private.deals_guard() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.removed_at is not null and new.removed_at is not distinct from old.removed_at then
    raise exception 'deal_removed' using errcode = 'P0001', hint = 'A removed deal can only be deleted';
  end if;
  if new.expires_at > now() + interval '30 days' then new.expires_at := now() + interval '30 days'; end if;
  if tg_op = 'INSERT' then
    new.expires_at := now() + interval '30 days';
    if (select count(*) from public.deals d where d.user_id = new.user_id and d.created_at > now() - interval '1 day') >= 10 then
      raise exception 'deal_limit' using errcode = 'P0001', hint = 'At most 10 deals a day';
    end if;
    if (select count(*) from public.deals d where d.user_id = new.user_id and d.status = 'active' and d.expires_at > now()) >= 30 then
      raise exception 'deal_limit' using errcode = 'P0001', hint = 'At most 30 open deals';
    end if;
  end if;
  return new;
end $$;

-- The owner's queue (app_admins only): deals with reports since they were last kept, with the
-- poster's name, counts by reason and up to 10 notes. Never who reported.
create function public.reported_deals()
returns table (id uuid, user_id uuid, first_name text, last_initial text, kind text, title text, item_type text,
               url text, note text, status text, created_at timestamptz, reports bigint, reasons jsonb, notes text[], held boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.app_admins a where a.user_id = (select auth.uid())) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
  select d.id, d.user_id, nullif(btrim(p.first_name), ''), nullif(left(btrim(coalesce(p.last_name, '')), 1), ''),
         d.kind, d.title, d.item_type, d.url, d.note, d.status, d.created_at,
         rc.n, rc.reasons, rc.notes, rc.n >= 3
  from public.deals d
  cross join lateral (
    select count(*) as n,
           (select jsonb_object_agg(g.reason, g.c) from (
              select r2.reason, count(*) as c from public.deal_reports r2
              where r2.deal_id = d.id and r2.created_at > coalesce(d.reviewed_at, '-infinity'::timestamptz)
              group by r2.reason) g) as reasons,
           (array_agg(r.note order by r.created_at desc) filter (where r.note is not null))[1:10] as notes,
           max(r.created_at) as last_at
    from public.deal_reports r
    where r.deal_id = d.id and r.created_at > coalesce(d.reviewed_at, '-infinity'::timestamptz)) rc
  left join public.profiles p on p.id = d.user_id
  where d.removed_at is null and rc.n > 0
  order by rc.n desc, rc.last_at desc
  limit 100;
end $$;

-- The owner removes a deal (with the reason its poster is shown) or keeps it (its reports so far
-- stop counting).
create function public.moderate_deal(target uuid, action text, reason text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.app_admins a where a.user_id = (select auth.uid())) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if action = 'remove' then
    update public.deals set removed_at = now(), removed_reason = coalesce(reason, 'other') where id = target and removed_at is null;
  elsif action = 'keep' then
    update public.deals set reviewed_at = now() where id = target and removed_at is null;
  else
    raise exception 'unknown action';
  end if;
end $$;

revoke execute on function public.reported_deals(), public.moderate_deal(uuid, text, text) from public, anon;
grant execute on function public.reported_deals(), public.moderate_deal(uuid, text, text) to authenticated;

-- Block a deal's poster from the card: block_rider() also accepts the poster of a deal the
-- caller can see (before: only riders sharing a group or a friendship row).
create or replace function public.block_rider(target uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not signed in'; end if;
  if target = me then raise exception 'that is you'; end if;
  if not private.shares_group(me, target)
     and not exists (
       select 1 from public.friendships f
       where (f.user_id = me and f.friend_id = target) or (f.user_id = target and f.friend_id = me))
     and not exists (
       select 1 from public.deals d
       where d.user_id = target and d.status = 'active' and d.expires_at > now() and d.removed_at is null
         and private.can_see_deal(d.user_id, d.audience)) then
    raise exception 'no such rider';
  end if;
  insert into public.rider_blocks (user_id, blocked_id) values (me, target) on conflict do nothing;
  delete from public.friendships f
    where (f.user_id = me and f.friend_id = target) or (f.user_id = target and f.friend_id = me);
end;
$$;
