-- CIQ-275: who sees a deal. Run after any change to deals or friendships. Makes riders A (poster),
-- F (A's friend), C (a stranger) and always ends with an exception that rolls everything back:
-- 'DEALS OK: …' or 'DEALS FAILED: …'.
do $$
declare
  a    uuid := gen_random_uuid();
  f    uuid := gen_random_uuid();
  c    uuid := gen_random_uuid();
  fid  uuid;   -- for friends
  eid  uuid;   -- for everyone
  code text;
  n    bigint;
  problems text[] := '{}';
begin
  insert into auth.users (id, email) values (a, a || '@test.invalid'), (f, f || '@test.invalid'), (c, c || '@test.invalid');
  update public.profiles set first_name = 'Alex', last_name = 'Rivera' where id = a;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  code := public.friend_code();
  insert into public.deals (kind, title, item_type, price, condition, area, audience)
    values ('listing', 'Race wheels', 'Wheels', 900, 'good', 'Boulder', 'friends') returning id into fid;
  insert into public.deals (kind, title, item_type, price, url, audience)
    values ('link', 'Chain sale', 'Chain', 25, 'https://shop.example/chain', 'everyone') returning id into eid;
  begin
    insert into public.deals (kind, title, item_type, url) values ('link', 'Bad', 'Chain', 'http://shop.example/x');
    problems := problems || 'took an http link';
  exception when check_violation then null; end;
  begin
    insert into public.deals (kind, title, item_type, url) values ('link', 'Bad', 'Chain', 'https://me@evil.example/x');
    problems := problems || 'took a link with a user name';
  exception when check_violation then null; end;
  begin
    insert into public.deals (user_id, kind, title, item_type, url) values (c, 'link', 'Spoof', 'Chain', 'https://shop.example/x');
    problems := problems || 'posted as someone else';
  exception when insufficient_privilege then null; end;
  update public.deals set expires_at = now() + interval '1 year' where id = eid;
  select count(*) into n from public.deals where id = eid and expires_at > now() + interval '31 days';
  if n > 0 then problems := problems || 'renewed past 30 days'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.deals; if n <> 1 then problems := problems || format('stranger sees %s deals, not 1', n); end if;
  select count(*) into n from public.deals where id = fid; if n > 0 then problems := problems || 'stranger sees a friends-only deal'; end if;
  select count(*) into n from public.deal_riders(array[fid]); if n > 0 then problems := problems || 'stranger gets the name from a friends deal'; end if;
  select count(*) into n from public.deal_riders(array[eid]) r where r.first_name = 'Alex' and r.last_initial = 'R';
  if n <> 1 then problems := problems || 'stranger misses the name on a public deal'; end if;
  update public.deals set price = 1 where id = eid; get diagnostics n = row_count;
  if n > 0 then problems := problems || 'stranger changed the deal'; end if;
  delete from public.deals where id = eid; get diagnostics n = row_count;
  if n > 0 then problems := problems || 'stranger deleted the deal'; end if;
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
  select count(*) into n from public.deals; if n <> 2 then problems := problems || format('friend sees %s deals, not 2', n); end if;
  reset role;

  -- Sold deals and expired ones leave everyone's list but the poster's.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  update public.deals set status = 'sold' where id = fid;
  select count(*) into n from public.deals; if n <> 2 then problems := problems || 'poster lost a sold deal'; end if;
  reset role;
  -- Blocking a stranger from a deal is CIQ-277; here the block is added directly.
  insert into public.rider_blocks (user_id, blocked_id) values (a, c);

  perform set_config('request.jwt.claims', json_build_object('sub', f, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.deals where id = fid; if n > 0 then problems := problems || 'friend sees a sold deal'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.deals; if n > 0 then problems := problems || 'blocked rider sees the public deal'; end if;
  reset role;

  -- A removed rider's deals go from everyone's list.
  update auth.users set banned_until = now() + interval '100 years' where id = a;
  perform set_config('request.jwt.claims', json_build_object('sub', f, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.deals; if n > 0 then problems := problems || 'removed rider''s deal still shows'; end if;
  reset role;

  if cardinality(problems) > 0 then
    raise exception 'DEALS FAILED: %', array_to_string(problems, '; ');
  end if;
  raise exception 'DEALS OK: poster, stranger, friend, sold, blocked and removed checked';
end
$$;
