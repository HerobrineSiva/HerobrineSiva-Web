begin;

alter table public.activity_log
  drop constraint if exists activity_log_actor_id_fkey,
  add constraint activity_log_actor_id_fkey
    foreign key (actor_id) references auth.users(id) on delete set null;

alter table public.activity_log
  add column actor_label text,
  add column category text not null default 'administration'
    check (category in (
      'achievements',
      'authentication',
      'certificates',
      'administration',
      'hall_of_fame',
      'identity',
      'media',
      'profile',
      'projects',
      'skills',
      'visitor_intelligence'
    )),
  add column resource_label text,
  add column description text not null default 'Legacy activity record.',
  add column metadata_safe boolean not null default false;

alter table public.activity_log enable row level security;

create index activity_log_category_idx on public.activity_log(category);
create index activity_log_action_idx on public.activity_log(action);
create index activity_log_actor_id_idx on public.activity_log(actor_id);
create index activity_log_created_id_idx
  on public.activity_log(created_at desc, id desc);

drop policy if exists admin_manage_activity_log on public.activity_log;
drop policy if exists activity_log_admin_read on public.activity_log;
create policy activity_log_admin_read
  on public.activity_log for select to authenticated
  using (private.is_admin());

revoke all on table public.activity_log from public, anon, authenticated;
grant select on table public.activity_log to authenticated;
grant insert on table public.activity_log to service_role;

commit;
