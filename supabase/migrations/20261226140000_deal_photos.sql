-- CIQ-278: photos on a rider's own listings.
-- Up to 4 photos per listing, shrunk to JPEG in the browser (re-encoding drops the location and
-- camera details a phone photo carries), kept in the private bucket `deal-photos` at
-- '<user id>/<deal id>/<uuid>.jpg'. deals.photos lists them in order. The poster writes and
-- deletes their own folder; anyone else can read a photo only while they can see its deal (the
-- deals read policy applies inside the storage policy) and only if the deal still lists it.
-- Files go with the deal (the app deletes them first) and with the account (server/account.cjs).

alter table public.deals add column photos text[] not null default '{}';

grant insert (photos) on public.deals to authenticated;
grant update (photos) on public.deals to authenticated;

-- Only listings, at most 4, each in the poster's own folder for this deal.
create function private.deal_photos_guard() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  p text;
begin
  if cardinality(new.photos) = 0 then return new; end if;
  if new.kind <> 'listing' then
    raise exception 'deal_photos' using errcode = 'P0001', hint = 'Only listings have photos';
  end if;
  if cardinality(new.photos) > 4 then
    raise exception 'deal_photos' using errcode = 'P0001', hint = 'At most 4 photos';
  end if;
  foreach p in array new.photos loop
    if p is null or p !~ ('^' || new.user_id::text || '/' || new.id::text || '/[0-9a-f-]{36}\.jpg$') then
      raise exception 'deal_photos' using errcode = 'P0001', hint = 'A photo must be in your folder for this listing';
    end if;
  end loop;
  if (select count(distinct x) from unnest(new.photos) x) <> cardinality(new.photos) then
    raise exception 'deal_photos' using errcode = 'P0001', hint = 'The same photo twice';
  end if;
  return new;
end $$;
revoke execute on function private.deal_photos_guard() from public, anon, authenticated;
create trigger deal_photos_guard before insert or update of photos, kind on public.deals
  for each row execute function private.deal_photos_guard();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('deal-photos', 'deal-photos', false, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

create policy "deal photos: poster or who can see the deal" on storage.objects for select to authenticated
  using (bucket_id = 'deal-photos' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.deals d
               where d.id::text = (storage.foldername(name))[2] and storage.objects.name = any(d.photos))));
create policy "deal photos: own folder insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'deal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "deal photos: own folder update" on storage.objects for update to authenticated
  using (bucket_id = 'deal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'deal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "deal photos: own folder delete" on storage.objects for delete to authenticated
  using (bucket_id = 'deal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
