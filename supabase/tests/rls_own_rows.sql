-- CIQ-28: each rider sees only their own data. Run it in the SQL editor (or with the Supabase
-- MCP execute_sql) whenever the schema changes. It changes nothing: it always ends with an
-- exception, which rolls everything back, and the exception's message is the result:
--   'RLS OK: …'      every check passed
--   'RLS FAILED: …'  what failed
-- As a stranger (a signed-in rider with no rows), for every table in public:
--   * row-level security is on;
--   * rows that exist (owned by someone else) can't be seen, updated or deleted;
--   * a row can't be inserted for someone else (tables with a user_id column).
-- Tables with no rows yet are only checked for RLS and inserts, so run it once real data exists.
do $$
declare
  stranger uuid := gen_random_uuid();
  victim   uuid;
  t        record;
  total    bigint;
  seen     bigint;
  changed  bigint;
  problems text[] := '{}';
  checked  int := 0;
begin
  for t in
    select c.relname as name, c.relrowsecurity as rls,
           exists (select 1 from information_schema.columns k
                   where k.table_schema = 'public' and k.table_name = c.relname and k.column_name = 'user_id') as has_user
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
    order by c.relname
  loop
    checked := checked + 1;
    if not t.rls then problems := problems || format('%s: RLS is off', t.name); end if;

    execute format('select count(*) from public.%I', t.name) into total;
    if t.has_user then
      execute format('select user_id from public.%I limit 1', t.name) into victim;
    end if;

    perform set_config('request.jwt.claims', json_build_object('sub', stranger, 'role', 'authenticated')::text, true);
    set local role authenticated;

    begin
      execute format('select count(*) from public.%I', t.name) into seen;
      if seen > 0 then problems := problems || format('%s: a stranger sees %s of %s rows', t.name, seen, total); end if;
    exception when insufficient_privilege then null; -- no select grant at all is fine too
    end;

    if total > 0 and t.has_user then
      begin
        execute format('update public.%I set user_id = user_id', t.name);
        get diagnostics changed = row_count;
        if changed > 0 then problems := problems || format('%s: a stranger updated %s rows', t.name, changed); end if;
      exception when insufficient_privilege then null;
      end;
      begin
        execute format('delete from public.%I', t.name);
        get diagnostics changed = row_count;
        if changed > 0 then problems := problems || format('%s: a stranger deleted %s rows', t.name, changed); end if;
      exception when insufficient_privilege then null;
      end;
    end if;

    if t.has_user and victim is not null then
      begin
        execute format('insert into public.%I (user_id) values ($1)', t.name) using victim;
        problems := problems || format('%s: a stranger inserted a row for someone else', t.name);
      exception
        when insufficient_privilege then null;  -- RLS refused it (42501): good
        when others then
          -- a NOT NULL or check error comes before RLS; it proves nothing either way
          if sqlstate not in ('23502', '23514', '22P02', '23503') then
            problems := problems || format('%s: insert failed oddly (%s)', t.name, sqlerrm);
          end if;
      end;
    end if;

    reset role;
    victim := null;
  end loop;

  if cardinality(problems) > 0 then
    raise exception 'RLS FAILED: %', array_to_string(problems, '; ');
  end if;
  raise exception 'RLS OK: % tables checked as a stranger', checked;
end
$$;
