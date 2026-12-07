begin;

create or replace function private.safe_visitor_route(p_path text)
returns text
language plpgsql
immutable
set search_path = ''
as $function$
declare
  v_path text;
begin
  if p_path is null then
    return null;
  end if;

  v_path := case
    when p_path = '/' then '/'
    else pg_catalog.regexp_replace(p_path, '/+$', '')
  end;

  return case
    when v_path in (
      '/', '/achievements', '/hall-of-fame', '/knowledge', '/privacy',
      '/profile', '/projects'
    ) then v_path
    when v_path = '/achievements/[achievement]'
      or v_path ~* '^/achievements/[a-z0-9][a-z0-9_-]{0,99}$'
      then '/achievements/[achievement]'
    when v_path = '/knowledge/[article]'
      or v_path ~* '^/knowledge/[a-z0-9][a-z0-9_-]{0,99}$'
      then '/knowledge/[article]'
    when v_path = '/projects/[project]'
      or v_path ~* '^/projects/[a-z0-9][a-z0-9_-]{0,99}$'
      then '/projects/[project]'
    when v_path = '/skills/[skill]'
      or v_path ~* '^/skills/[a-z0-9][a-z0-9_-]{0,99}$'
      then '/skills/[skill]'
    else null
  end;
end;
$function$;

create or replace function private.safe_visitor_title(p_route text)
returns text
language sql
immutable
set search_path = ''
as $function$
  select case p_route
    when '/' then 'Home'
    when '/achievements' then 'Achievements'
    when '/achievements/[achievement]' then 'Achievement details'
    when '/hall-of-fame' then 'Hall of Fame'
    when '/knowledge' then 'Knowledge'
    when '/knowledge/[article]' then 'Knowledge article'
    when '/privacy' then 'Privacy'
    when '/profile' then 'Profile'
    when '/projects' then 'Projects'
    when '/projects/[project]' then 'Project details'
    when '/skills/[skill]' then 'Skill details'
    else null
  end;
$function$;

revoke all on function private.safe_visitor_route(text)
  from public, anon, authenticated, service_role;
revoke all on function private.safe_visitor_title(text)
  from public, anon, authenticated, service_role;

create table private.visitor_analytics_revocations (
  visitor_id uuid primary key,
  revoked_at timestamptz not null default now()
);
alter table private.visitor_analytics_revocations enable row level security;
revoke all on table private.visitor_analytics_revocations
  from public, anon, authenticated, service_role;

with mapped as (
  select
    id,
    private.safe_visitor_route(page_path) as safe_path
  from public.visitor_page_views
)
delete from public.visitor_page_views as view
using mapped
where view.id = mapped.id
  and mapped.safe_path is null;

with mapped as (
  select
    id,
    private.safe_visitor_route(page_path) as safe_path,
    private.safe_visitor_route(previous_page_path) as safe_previous_path
  from public.visitor_page_views
)
update public.visitor_page_views as view
set page_path = mapped.safe_path,
    page_title = private.safe_visitor_title(mapped.safe_path),
    previous_page_path = mapped.safe_previous_path
from mapped
where view.id = mapped.id;

alter table public.visitor_page_views
  drop constraint visitor_page_views_session_id_sequence_number_key;

with numbered as (
  select
    id,
    pg_catalog.row_number() over (
      partition by session_id
      order by sequence_number, viewed_at, id
    )::integer as safe_sequence,
    pg_catalog.lag(page_path) over (
      partition by session_id
      order by sequence_number, viewed_at, id
    ) as safe_previous_path
  from public.visitor_page_views
)
update public.visitor_page_views as view
set sequence_number = numbered.safe_sequence,
    previous_page_path = numbered.safe_previous_path
from numbered
where view.id = numbered.id;

alter table public.visitor_page_views
  add constraint visitor_page_views_session_id_sequence_number_key
  unique (session_id, sequence_number);

update public.visitor_sessions as session
set page_view_count = (
  select pg_catalog.count(*)
  from public.visitor_page_views as view
  where view.session_id = session.id
);

update public.visitors as visitor
set total_page_views = (
  select pg_catalog.count(*)
  from public.visitor_page_views as view
  where view.visitor_id = visitor.id
);

alter table public.visitor_sessions
  add column creation_request_id uuid not null default gen_random_uuid();
create unique index visitor_sessions_creation_request_idx
  on public.visitor_sessions (creation_request_id);

alter table public.visitor_page_views
  add column request_id uuid not null default gen_random_uuid();
create unique index visitor_page_views_request_id_idx
  on public.visitor_page_views (request_id);

create or replace function public.ensure_visitor_identity(
  p_visitor_id uuid,
  p_browser_name text,
  p_browser_version text,
  p_operating_system text,
  p_device_category text,
  p_referrer_source text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Visitor ingestion is restricted to the server.'
      using errcode = '42501';
  end if;

  if p_visitor_id is null
     or p_browser_name is null or length(p_browser_name) > 40
     or p_browser_version is not null and length(p_browser_version) > 12
     or p_operating_system is null or length(p_operating_system) > 40
     or p_device_category is null
     or p_device_category not in ('desktop', 'mobile', 'tablet')
     or p_referrer_source is not null and length(p_referrer_source) > 253 then
    raise exception 'Invalid visitor metadata.'
      using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_visitor_id::text, 0)
  );

  if exists (
    select 1
    from private.visitor_analytics_revocations
    where visitor_id = p_visitor_id
  ) then
    return false;
  end if;

  insert into public.visitors (
    id, browser_name, browser_version, operating_system,
    device_category, referrer_source
  )
  values (
    p_visitor_id, p_browser_name, p_browser_version, p_operating_system,
    p_device_category, p_referrer_source
  )
  on conflict (id) do update
  set last_seen_at = now(),
      browser_name = excluded.browser_name,
      browser_version = excluded.browser_version,
      operating_system = excluded.operating_system,
      device_category = excluded.device_category,
      referrer_source = excluded.referrer_source;

  return true;
end;
$function$;

create or replace function public.record_visitor_session(
  p_visitor_id uuid,
  p_session_id uuid,
  p_creation_request_id uuid,
  p_browser_name text,
  p_browser_version text,
  p_operating_system text,
  p_device_category text,
  p_referrer_source text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_session_id uuid;
  v_existing_visitor_id uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Visitor ingestion is restricted to the server.'
      using errcode = '42501';
  end if;

  if p_visitor_id is null or p_session_id is null
     or p_creation_request_id is null
     or p_browser_name is null or length(p_browser_name) > 40
     or p_browser_version is not null and length(p_browser_version) > 12
     or p_operating_system is null or length(p_operating_system) > 40
     or p_device_category is null
     or p_device_category not in ('desktop', 'mobile', 'tablet')
     or p_referrer_source is not null and length(p_referrer_source) > 253 then
    raise exception 'Invalid visitor session metadata.'
      using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_visitor_id::text, 0)
  );

  if exists (
    select 1
    from private.visitor_analytics_revocations
    where visitor_id = p_visitor_id
  ) then
    return null;
  end if;

  if not exists (
    select 1 from public.visitors where id = p_visitor_id
  ) then
    return null;
  end if;

  insert into public.visitor_sessions (
    id, visitor_id, creation_request_id, browser_name, browser_version,
    operating_system, device_category, referrer_source
  )
  values (
    p_session_id, p_visitor_id, p_creation_request_id, p_browser_name,
    p_browser_version, p_operating_system, p_device_category,
    p_referrer_source
  )
  on conflict (creation_request_id) do nothing
  returning id into v_session_id;

  if v_session_id is null then
    select id, visitor_id
    into v_session_id, v_existing_visitor_id
    from public.visitor_sessions
    where creation_request_id = p_creation_request_id;

    if v_existing_visitor_id <> p_visitor_id then
      raise exception 'Visitor session request does not match its owner.'
        using errcode = '42501';
    end if;

    return v_session_id;
  end if;

  update public.visitors
  set total_sessions = total_sessions + 1,
      last_seen_at = now(),
      browser_name = p_browser_name,
      browser_version = p_browser_version,
      operating_system = p_operating_system,
      device_category = p_device_category,
      referrer_source = p_referrer_source
  where id = p_visitor_id;

  return v_session_id;
end;
$function$;

create or replace function public.record_visitor_page_view(
  p_visitor_id uuid,
  p_session_id uuid,
  p_page_path text,
  p_page_title text,
  p_request_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_sequence_number integer;
  v_previous_page_path text;
  v_last_activity_at timestamptz;
  v_ended_at timestamptz;
  v_existing_session_id uuid;
  v_existing_visitor_id uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Visitor ingestion is restricted to the server.'
      using errcode = '42501';
  end if;

  if p_visitor_id is null
     or p_session_id is null
     or p_request_id is null
     or p_page_path is null
     or p_page_path not in (
       '/', '/achievements', '/achievements/[achievement]',
       '/hall-of-fame', '/knowledge', '/knowledge/[article]',
       '/privacy', '/profile', '/projects', '/projects/[project]',
       '/skills/[skill]'
     )
     or p_page_title is null
     or p_page_title <> private.safe_visitor_title(p_page_path) then
    raise exception 'Invalid visitor page-view data.'
      using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_visitor_id::text, 0)
  );

  if exists (
    select 1
    from private.visitor_analytics_revocations
    where visitor_id = p_visitor_id
  ) then
    return pg_catalog.jsonb_build_object('revoked', true);
  end if;

  select session_id, visitor_id, sequence_number
  into v_existing_session_id, v_existing_visitor_id, v_sequence_number
  from public.visitor_page_views
  where request_id = p_request_id;

  if found then
    if v_existing_visitor_id <> p_visitor_id then
      raise exception 'Page-view request does not match its owner.'
        using errcode = '42501';
    end if;
    return pg_catalog.jsonb_build_object(
      'session_id', v_existing_session_id,
      'sequence_number', v_sequence_number,
      'replayed', true
    );
  end if;

  select session.last_activity_at, session.ended_at
  into v_last_activity_at, v_ended_at
  from public.visitor_sessions as session
  where session.id = p_session_id
    and session.visitor_id = p_visitor_id
  for update;

  if not found
     or v_ended_at is not null
     or v_last_activity_at < now() - interval '30 minutes' then
    raise exception 'Visitor session is invalid or expired.'
      using errcode = '42501';
  end if;

  select coalesce(max(view.sequence_number), 0) + 1, (
    select previous.page_path
    from public.visitor_page_views as previous
    where previous.session_id = p_session_id
    order by previous.sequence_number desc
    limit 1
  )
  into v_sequence_number, v_previous_page_path
  from public.visitor_page_views as view
  where view.session_id = p_session_id;

  insert into public.visitor_page_views (
    visitor_id, session_id, sequence_number, request_id,
    page_path, page_title, previous_page_path
  )
  values (
    p_visitor_id, p_session_id, v_sequence_number, p_request_id,
    p_page_path, p_page_title, v_previous_page_path
  );

  update public.visitor_sessions
  set last_activity_at = now(),
      page_view_count = page_view_count + 1
  where id = p_session_id
    and visitor_id = p_visitor_id;

  update public.visitors
  set last_seen_at = now(),
      total_page_views = total_page_views + 1
  where id = p_visitor_id;

  return pg_catalog.jsonb_build_object(
    'session_id', p_session_id,
    'sequence_number', v_sequence_number,
    'replayed', false
  );
end;
$function$;

create or replace function public.withdraw_visitor_analytics(
  p_visitor_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if p_visitor_id is null then
    raise exception 'A visitor identifier is required.'
      using errcode = '22023';
  end if;

  if coalesce(auth.role(), '') <> 'service_role'
     and not (
       coalesce(auth.role(), '') = 'authenticated'
       and private.is_admin()
     ) then
    raise exception 'Visitor history deletion is restricted.'
      using errcode = '42501';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_visitor_id::text, 0)
  );

  insert into private.visitor_analytics_revocations (visitor_id, revoked_at)
  values (p_visitor_id, now())
  on conflict (visitor_id) do update
  set revoked_at = excluded.revoked_at;

  delete from public.visitors where id = p_visitor_id;
end;
$function$;

revoke all on function public.ensure_visitor_identity(
  uuid, text, text, text, text, text
) from public, anon, authenticated;
grant execute on function public.ensure_visitor_identity(
  uuid, text, text, text, text, text
) to service_role;

revoke all on function public.record_visitor_session(
  uuid, uuid, uuid, text, text, text, text, text
) from public, anon, authenticated;
grant execute on function public.record_visitor_session(
  uuid, uuid, uuid, text, text, text, text, text
) to service_role;

revoke all on function public.record_visitor_page_view(
  uuid, uuid, text, text, uuid
) from public, anon, authenticated;
grant execute on function public.record_visitor_page_view(
  uuid, uuid, text, text, uuid
) to service_role;

revoke all on function public.withdraw_visitor_analytics(uuid)
  from public, anon;
grant execute on function public.withdraw_visitor_analytics(uuid)
  to authenticated, service_role;

drop function public.record_visitor_session(
  uuid, uuid, text, text, text, text, text
);
drop function public.record_visitor_page_view(uuid, uuid, text, text);

create or replace function public.prune_visitor_analytics(
  p_retention_days integer
)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_last_run_at timestamptz;
  v_deleted_count integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Visitor retention is restricted to the server.'
      using errcode = '42501';
  end if;

  if p_retention_days < 30 or p_retention_days > 730 then
    raise exception 'Retention must be between 30 and 730 days.'
      using errcode = '22023';
  end if;

  insert into private.visitor_analytics_maintenance (job_name, last_run_at)
  values ('daily_retention', '-infinity')
  on conflict (job_name) do nothing;

  select last_run_at into v_last_run_at
  from private.visitor_analytics_maintenance
  where job_name = 'daily_retention'
  for update;

  if v_last_run_at > now() - interval '1 day' then
    return 0;
  end if;

  update private.visitor_analytics_maintenance
  set last_run_at = now()
  where job_name = 'daily_retention';

  delete from public.visitors
  where last_seen_at < now() - make_interval(days => p_retention_days);
  get diagnostics v_deleted_count = row_count;

  delete from private.visitor_analytics_revocations
  where revoked_at < now() - interval '400 days';

  return v_deleted_count;
end;
$function$;

commit;
