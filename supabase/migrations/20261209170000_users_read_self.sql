begin;

drop policy if exists users_read_self
  on public.users;

create policy users_read_self
  on public.users
  for select
  to authenticated
  using (id = (select auth.uid()));

commit;