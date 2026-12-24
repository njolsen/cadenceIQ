-- CIQ-275: bike deals in Social. A rider posts a deal they found (a shop link) or lists their
-- own bike or part for sale, for their accepted friends or for every signed-in CadenceIQ rider
-- (never the open web). CadenceIQ never fetches the link and takes no part in a sale.

create table public.deals (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('link', 'listing')),
  title      text not null check (length(btrim(title)) between 1 and 120),
  item_type  text not null check (length(item_type) between 1 and 40),   -- 'Bike' or a garage part type
  brand      text check (length(brand) <= 60),
  price      numeric(10,2) check (price >= 0 and price < 100000),         -- US dollars for now
  was_price  numeric(10,2) check (was_price >= 0 and was_price < 100000), -- a link's usual price
  url        text check (url is null or (length(url) <= 500 and url ~ '^https://[^[:space:]/@]+(/[^[:space:]]*)?$')),
  condition  text check (condition in ('new', 'like_new', 'good', 'fair', 'for_parts')),
  area       text check (length(area) <= 60),                             -- a listing's town or region, typed
  note       text check (length(note) <= 1000),
  audience   text not null default 'friends' check (audience in ('friends', 'everyone')),
  status     text not null default 'active' check (status in ('active', 'sold')),
  expires_at timestamptz not null default now() + interval '30 days',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint deals_link_has_url check (kind <> 'link' or url is not null),
  constraint deals_listing_condition check (kind <> 'listing' or condition is not null),
  constraint deals_link_no_area check (kind <> 'link' or (area is null and condition is null))
);
create index deals_user_idx on public.deals (user_id);
create index deals_active_idx on public.deals (expires_at desc) where status = 'active';
create trigger set_updated_at before update on public.deals for each row execute function public.set_updated_at();

-- A deal can live at most 30 days from its last renewal; posting is capped so Deals can't be flooded.
create function private.deals_guard() returns trigger language plpgsql security definer set search_path = '' as $$
begin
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
revoke execute on function private.deals_guard() from public, anon, authenticated;
create trigger deals_guard before insert or update on public.deals for each row execute function private.deals_guard();

-- Who may see another rider's deal: they aren't removed, neither side blocks, and it's for
-- everyone or they're accepted friends.
create function private.can_see_deal(poster uuid, aud text)
returns boolean language sql stable security definer set search_path = '' as $$
  select poster = (select auth.uid()) or (
    not exists (select 1 from auth.users u where u.id = poster and u.banned_until > now())
    and not private.has_blocked(poster, (select auth.uid()))
    and not private.has_blocked((select auth.uid()), poster)
    and (aud = 'everyone' or private.is_friend(poster)));
$$;
revoke execute on function private.can_see_deal(uuid, text) from public, anon;
grant execute on function private.can_see_deal(uuid, text) to authenticated;

alter table public.deals enable row level security;
revoke all on public.deals from anon, authenticated;
grant select, delete on public.deals to authenticated;
grant insert (kind, title, item_type, brand, price, was_price, url, condition, area, note, audience) on public.deals to authenticated;
grant update (title, item_type, brand, price, was_price, url, condition, area, note, audience, status, expires_at) on public.deals to authenticated;

create policy "Riders read deals they may see" on public.deals for select to authenticated
  using ((select auth.uid()) = user_id
         or (status = 'active' and expires_at > now() and private.can_see_deal(user_id, audience)));
create policy "Riders post their own deals" on public.deals for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Riders change their own deals" on public.deals for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Riders delete their own deals" on public.deals for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Posters' first name, last initial and photo, for deals the caller may see.
create function public.deal_riders(ids uuid[])
returns table (user_id uuid, first_name text, last_initial text, avatar_url text)
language sql stable security definer set search_path = '' as $$
  select distinct p.id,
         nullif(btrim(p.first_name), ''), nullif(left(btrim(coalesce(p.last_name, '')), 1), ''), p.avatar_url
  from public.deals d
  join public.profiles p on p.id = d.user_id
  where d.id = any(ids[1:200])
    and (d.user_id = (select auth.uid())
         or (d.status = 'active' and d.expires_at > now() and private.can_see_deal(d.user_id, d.audience)));
$$;
revoke execute on function public.deal_riders(uuid[]) from public, anon;
grant execute on function public.deal_riders(uuid[]) to authenticated;
