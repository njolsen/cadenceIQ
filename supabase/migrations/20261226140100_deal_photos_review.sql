-- CIQ-278: the owner sees a reported listing's photos, so a photo can be judged too.
-- An admin (app_admins) may read a deal-photos file only while its deal is in the reported queue
-- (reports since it was last kept, not removed) and the deal still lists it. reported_deals()
-- now returns the listing's photo paths; the browser signs them like any other.

create function private.deal_photo_in_review(object_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_admins a where a.user_id = (select auth.uid()))
     and exists (
       select 1 from public.deals d
       where d.id::text = split_part(object_name, '/', 2)
         and d.removed_at is null
         and object_name = any(d.photos)
         and exists (select 1 from public.deal_reports r
                     where r.deal_id = d.id and r.created_at > coalesce(d.reviewed_at, '-infinity'::timestamptz)));
$$;
revoke execute on function private.deal_photo_in_review(text) from public, anon;
grant execute on function private.deal_photo_in_review(text) to authenticated;

create policy "deal photos: owner reviews reported listings" on storage.objects for select to authenticated
  using (bucket_id = 'deal-photos' and private.deal_photo_in_review(name));

drop function public.reported_deals();
create function public.reported_deals()
returns table (id uuid, user_id uuid, first_name text, last_initial text, kind text, title text, item_type text,
               url text, note text, status text, created_at timestamptz, reports bigint, reasons jsonb, notes text[], held boolean,
               photos text[])
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.app_admins a where a.user_id = (select auth.uid())) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
  select d.id, d.user_id, nullif(btrim(p.first_name), ''), nullif(left(btrim(coalesce(p.last_name, '')), 1), ''),
         d.kind, d.title, d.item_type, d.url, d.note, d.status, d.created_at,
         rc.n, rc.reasons, rc.notes, rc.n >= 3, d.photos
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
revoke execute on function public.reported_deals() from public, anon;
grant execute on function public.reported_deals() to authenticated;
