-- CIQ-278: who can read a listing's photos. Run after any change to deals, deal photos or the
-- deal-photos bucket's policies. Makes riders A (poster), F (A's friend), C (a stranger) and an admin,
-- adds storage rows directly (nothing is uploaded) and always ends with an exception that rolls
-- everything back: 'DEAL PHOTOS OK: …' or 'DEAL PHOTOS FAILED: …'.
do $$
declare
  a    uuid := gen_random_uuid();
  f    uuid := gen_random_uuid();
  c    uuid := gen_random_uuid();
  adm  uuid := gen_random_uuid();
  lid  uuid;   -- a's listing for friends
  kid  uuid;   -- a's link deal
  p1   text;
  p2   text;
  code text;
  n    bigint;
  problems text[] := '{}';
begin
  insert into auth.users (id, email) values (a, a || '@test.invalid'), (f, f || '@test.invalid'), (c, c || '@test.invalid'), (adm, adm || '@test.invalid');
  insert into public.app_admins (user_id) values (adm);

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  code := public.friend_code();
  insert into public.deals (kind, title, item_type, price, condition, area, audience)
    values ('listing', 'Race wheels', 'Wheels', 900, 'good', 'Boulder', 'friends') returning id into lid;
  insert into public.deals (kind, title, item_type, url, audience)
    values ('link', 'Chain sale', 'Chain', 'https://shop.example/chain', 'everyone') returning id into kid;
  p1 := a || '/' || lid || '/' || gen_random_uuid() || '.jpg';
  p2 := a || '/' || lid || '/' || gen_random_uuid() || '.jpg';
  update public.deals set photos = array[p1] where id = lid;
  begin
    update public.deals set photos = array[c || '/' || lid || '/' || gen_random_uuid() || '.jpg'] where id = lid;
    problems := problems || 'took a photo from someone else''s folder';
  exception when raise_exception then null; end;
  begin
    update public.deals set photos = array[a || '/' || kid || '/' || gen_random_uuid() || '.jpg'] where id = kid;
    problems := problems || 'took a photo on a link deal';
  exception when raise_exception then null; end;
  begin
    update public.deals set photos = array[p1, p1] where id = lid;
    problems := problems || 'took the same photo twice';
  exception when raise_exception then null; end;
  begin
    update public.deals set photos = array(select a || '/' || lid || '/' || gen_random_uuid() || '.jpg' from generate_series(1, 5)) where id = lid;
    problems := problems || 'took 5 photos';
  exception when raise_exception then null; end;
  reset role;

  -- The files, as Storage would hold them: p1 is on the listing, p2 isn't (yet).
  insert into storage.objects (bucket_id, name, owner_id) values ('deal-photos', p1, a::text), ('deal-photos', p2, a::text);

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from storage.objects where bucket_id = 'deal-photos' and name in (p1, p2);
  if n <> 2 then problems := problems || format('poster reads %s of their photos, not 2', n); end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from storage.objects where bucket_id = 'deal-photos' and name in (p1, p2);
  if n > 0 then problems := problems || 'stranger reads a friends-only listing''s photo'; end if;
  begin
    insert into storage.objects (bucket_id, name, owner_id) values ('deal-photos', a || '/' || lid || '/x.jpg', c::text);
    problems := problems || 'stranger wrote into the poster''s folder';
  exception when insufficient_privilege then null; end;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', f, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.request_friend(invite => code);
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.accept_friend(f);
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', f, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from storage.objects where bucket_id = 'deal-photos' and name = p1;
  if n <> 1 then problems := problems || 'friend can''t read the listing''s photo'; end if;
  select count(*) into n from storage.objects where bucket_id = 'deal-photos' and name = p2;
  if n > 0 then problems := problems || 'friend reads a photo the listing doesn''t list'; end if;
  reset role;

  -- The owner: nothing until the listing is reported, then only the photos it lists.
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from storage.objects where bucket_id = 'deal-photos' and name in (p1, p2);
  if n > 0 then problems := problems || 'owner reads photos of a listing nobody reported'; end if;
  reset role;
  insert into public.deal_reports (deal_id, user_id, reason) values (lid, f, 'offensive');
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from storage.objects where bucket_id = 'deal-photos' and name = p1;
  if n <> 1 then problems := problems || 'owner can''t read a reported listing''s photo'; end if;
  select count(*) into n from storage.objects where bucket_id = 'deal-photos' and name = p2;
  if n > 0 then problems := problems || 'owner reads a photo the reported listing doesn''t list'; end if;
  select count(*) into n from public.reported_deals() r where r.id = lid and r.photos = array[p1];
  if n <> 1 then problems := problems || 'reported_deals() doesn''t return the listing''s photos'; end if;
  perform public.moderate_deal(lid, 'keep');
  select count(*) into n from storage.objects where bucket_id = 'deal-photos' and name = p1;
  if n > 0 then problems := problems || 'owner still reads the photo after keeping the listing'; end if;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from storage.objects where bucket_id = 'deal-photos' and name = p1;
  if n > 0 then problems := problems || 'a report let a stranger read the photo'; end if;
  reset role;

  -- Sold: the listing leaves friends' lists, and so do its photos.
  update public.deals set status = 'sold' where id = lid;
  perform set_config('request.jwt.claims', json_build_object('sub', f, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from storage.objects where bucket_id = 'deal-photos' and name = p1;
  if n > 0 then problems := problems || 'friend reads a sold listing''s photo'; end if;
  reset role;

  if cardinality(problems) > 0 then
    raise exception 'DEAL PHOTOS FAILED: %', array_to_string(problems, '; ');
  end if;
  raise exception 'DEAL PHOTOS OK: poster, stranger, friend, owner review, unlisted, sold, folders and limits checked';
end
$$;
