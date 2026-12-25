-- CIQ-279: the insert policy looked up the question being answered in deal_questions itself,
-- which Postgres refuses as recursive. The look-up moves into a security definer helper.

create function private.asked_question(question uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.deal_questions q where q.id = question and q.user_id = (select auth.uid()));
$$;
revoke execute on function private.asked_question(uuid) from public, anon;
grant execute on function private.asked_question(uuid) to authenticated;

drop policy "Riders ask and answer" on public.deal_questions;
create policy "Riders ask and answer" on public.deal_questions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.deals d
                where d.id = deal_id and d.status = 'active' and d.expires_at > now() and d.removed_at is null
                  and ((parent_id is null and d.user_id <> (select auth.uid()))
                       or (parent_id is not null and (d.user_id = (select auth.uid()) or private.asked_question(parent_id))))));
