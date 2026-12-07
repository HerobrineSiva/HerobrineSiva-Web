begin;

create table public.visitors (
  id uuid primary key,
  id_text text generated always as (id::text) stored unique,
  identity_status text not null default 'anonymous'
    check (identity_status in ('anonymous', 'google_verified', 'account_linked')),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  total_sessions integer not null default 0 check (total_sessions >= 0),
  total_page_views integer not null default 0 check (total_page_views >= 0),
  browser_name text not null default 'Other',
  browser_version text,
  operating_system text not null default 'Other',
  device_category text not null default 'desktop'
    check (device_category in ('desktop', 'mobile', 'tablet')),
  referrer_source text
);

create table public.visitor_sessions (
  id uuid primary key,
  visitor_id uuid not null references public.visitors(id) on delete cascade,
  started_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now(),
  ended_at timestamptz,
  browser_name text not null,
  browser_version text,
  operating_system text not null,
  device_category text not null
    check (device_category in ('desktop', 'mobile', 'tablet')),
  referrer_source text,
  page_view_count integer not null default 0 check (page_view_count >= 0),
  unique (id, visitor_id),
  check (ended_at is null or ended_at >= started_at)
);

create table public.visitor_page_views (
  id uuid primary key default gen_random_uuid(),
  visitor_id uuid not null,
  session_id uuid not null,
  sequence_number integer not null check (sequence_number > 0),
  page_path text not null
    check (
      page_path like '/%'
      and page_path not like '//%'
      and position('?' in page_path) = 0
      and position('#' in page_path) = 0
    ),
  page_title text not null default '',
  previous_page_path text,
  viewed_at timestamptz not null default now(),
  foreign key (session_id, visitor_id)
    references public.visitor_sessions(id, visitor_id) on delete cascade,
  unique (session_id, sequence_number)
);

create table public.visitor_identity_links (
  visitor_id uuid primary key references public.visitors(id) on delete cascade,
  account_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('google', 'email')),
  linked_at timestamptz not null default now()
);

create index visitors_last_seen_idx
  on public.visitors (last_seen_at desc, id);
create index visitors_identity_status_idx
  on public.visitors (identity_status, last_seen_at desc);
create index visitors_device_idx
  on public.visitors (device_category, last_seen_at desc);
create index visitors_browser_idx
  on public.visitors (browser_name, last_seen_at desc);
create index visitor_sessions_visitor_started_idx
  on public.visitor_sessions (visitor_id, started_at desc);
create index visitor_sessions_active_idx
  on public.visitor_sessions (last_activity_at desc)
  where ended_at is null;
create index visitor_page_views_visitor_viewed_idx
  on public.visitor_page_views (visitor_id, viewed_at desc);
create index visitor_page_views_path_viewed_idx
  on public.visitor_page_views (page_path, viewed_at desc);
create index visitor_identity_links_account_idx
  on public.visitor_identity_links (account_id);

alter table public.visitors enable row level security;
alter table public.visitor_sessions enable row level security;
alter table public.visitor_page_views enable row level security;
alter table public.visitor_identity_links enable row level security;

revoke all on table public.visitors from public, anon, authenticated;
revoke all on table public.visitor_sessions from public, anon, authenticated;
revoke all on table public.visitor_page_views from public, anon, authenticated;
revoke all on table public.visitor_identity_links from public, anon, authenticated;

grant select, delete on table public.visitors to authenticated;
grant select on table public.visitor_sessions to authenticated;
grant select on table public.visitor_page_views to authenticated;
grant select on table public.visitor_identity_links to authenticated;

grant all on table public.visitors to service_role;
grant all on table public.visitor_sessions to service_role;
grant all on table public.visitor_page_views to service_role;
grant all on table public.visitor_identity_links to service_role;

create policy admin_manage_visitors
  on public.visitors for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

create policy admin_manage_visitor_sessions
  on public.visitor_sessions for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

create policy admin_manage_visitor_page_views
  on public.visitor_page_views for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

create policy admin_manage_visitor_identity_links
  on public.visitor_identity_links for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

create or replace function public.link_visitor_account(
  p_visitor_id uuid,
  p_account_id uuid,
  p_provider text
)
returns text
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_existing_account_id uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Visitor account linking is restricted to the server.'
      using errcode = '42501';
  end if;

  if p_provider is null or p_provider not in ('google', 'email') then
    raise exception 'Unsupported account provider.'
      using errcode = '22023';
  end if;

  perform 1
  from public.visitors
  where id = p_visitor_id
  for update;
  if not found then
    raise exception 'Visitor history was not found.'
      using errcode = 'P0002';
  end if;

  select account_id into v_existing_account_id
  from public.visitor_identity_links
  where visitor_id = p_visitor_id;

  if found then
    if v_existing_account_id = p_account_id then
      return 'already_linked';
    end if;
    raise exception 'Visitor history is already linked to an account.'
      using errcode = '23505';
  end if;

  insert into public.visitor_identity_links (
    visitor_id, account_id, provider
  )
  values (p_visitor_id, p_account_id, p_provider);

  update public.visitors
  set identity_status = case
    when p_provider = 'google' then 'google_verified'
    else 'account_linked'
  end
  where id = p_visitor_id;

  return 'linked';
end;
$function$;

create or replace function public.record_visitor_session(
  p_visitor_id uuid,
  p_session_id uuid,
  p_browser_name text,
  p_browser_version text,
  p_operating_system text,
  p_device_category text,
  p_referrer_source text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Visitor ingestion is restricted to the server.'
      using errcode = '42501';
  end if;

  if p_browser_name is null or length(p_browser_name) > 40
     or p_browser_version is not null and length(p_browser_version) > 12
     or p_operating_system is null or length(p_operating_system) > 40
     or p_device_category is null
     or p_device_category not in ('desktop', 'mobile', 'tablet')
     or p_referrer_source is not null and length(p_referrer_source) > 253 then
    raise exception 'Invalid visitor session metadata.'
      using errcode = '22023';
  end if;

  insert into public.visitor_sessions (
    id, visitor_id, browser_name, browser_version,
    operating_system, device_category, referrer_source
  )
  values (
    p_session_id, p_visitor_id, p_browser_name, p_browser_version,
    p_operating_system, p_device_category, p_referrer_source
  );

  update public.visitors
  set total_sessions = total_sessions + 1,
      last_seen_at = now(),
      browser_name = p_browser_name,
      browser_version = p_browser_version,
      operating_system = p_operating_system,
      device_category = p_device_category,
      referrer_source = p_referrer_source
  where id = p_visitor_id;

  if not found then
    raise exception 'Visitor record does not exist.'
      using errcode = 'P0002';
  end if;
end;
$function$;

create or replace function public.record_visitor_page_view(
  p_visitor_id uuid,
  p_session_id uuid,
  p_page_path text,
  p_page_title text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_sequence_number integer;
  v_previous_page_path text;
  v_last_activity_at timestamptz;
  v_ended_at timestamptz;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Visitor ingestion is restricted to the server.'
      using errcode = '42501';
  end if;

  if p_page_path is null
     or length(p_page_path) > 2048
     or p_page_path not like '/%'
     or p_page_path like '//%'
     or position('?' in p_page_path) > 0
     or position('#' in p_page_path) > 0
     or p_page_title is null
     or length(p_page_title) > 200 then
    raise exception 'Invalid visitor page-view data.'
      using errcode = '22023';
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
    visitor_id, session_id, sequence_number, page_path, page_title,
    previous_page_path
  )
  values (
    p_visitor_id, p_session_id, v_sequence_number, p_page_path,
    p_page_title, v_previous_page_path
  );

  update public.visitor_sessions
  set last_activity_at = now(),
      page_view_count = page_view_count + 1
  where id = p_session_id;

  update public.visitors
  set last_seen_at = now(),
      total_page_views = total_page_views + 1
  where id = p_visitor_id;

  return v_sequence_number;
end;
$function$;

revoke all on function public.record_visitor_page_view(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.record_visitor_page_view(uuid, uuid, text, text)
  to service_role;
revoke all on function public.link_visitor_account(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.link_visitor_account(uuid, uuid, text)
  to service_role;
revoke all on function public.record_visitor_session(
  uuid, uuid, text, text, text, text, text
) from public, anon, authenticated;
grant execute on function public.record_visitor_session(
  uuid, uuid, text, text, text, text, text
) to service_role;

create or replace function public.get_visitor_analytics_summary()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $function$
begin
  if not private.is_admin() then
    raise exception 'Administrator access is required.'
      using errcode = '42501';
  end if;

  return jsonb_build_object(
    'totalVisitors', (select count(*) from public.visitors),
    'newVisitors', (
      select count(*) from public.visitors
      where first_seen_at >= now() - interval '30 days'
        and total_sessions <= 1
    ),
    'returningVisitors', (
      select count(*) from public.visitors where total_sessions > 1
    ),
    'activeSessions', (
      select count(*) from public.visitor_sessions
      where ended_at is null
        and last_activity_at >= now() - interval '30 minutes'
    ),
    'totalPageViews', (select count(*) from public.visitor_page_views),
    'topPages', coalesce((
      select jsonb_agg(to_jsonb(page_stats))
      from (
        select page_path as path, count(*) as views
        from public.visitor_page_views
        where viewed_at >= now() - interval '30 days'
        group by page_path
        order by count(*) desc, page_path
        limit 8
      ) as page_stats
    ), '[]'::jsonb),
    'browsers', coalesce((
      select jsonb_agg(to_jsonb(browser_stats))
      from (
        select browser_name as name, count(*) as visitors
        from public.visitors
        group by browser_name
        order by count(*) desc, browser_name
        limit 8
      ) as browser_stats
    ), '[]'::jsonb),
    'devices', coalesce((
      select jsonb_agg(to_jsonb(device_stats))
      from (
        select device_category as name, count(*) as visitors
        from public.visitors
        group by device_category
        order by count(*) desc, device_category
      ) as device_stats
    ), '[]'::jsonb),
    'referrers', coalesce((
      select jsonb_agg(to_jsonb(referrer_stats))
      from (
        select referrer_source as source, count(*) as visits
        from public.visitor_sessions
        where referrer_source is not null
        group by referrer_source
        order by count(*) desc, referrer_source
        limit 8
      ) as referrer_stats
    ), '[]'::jsonb),
    'dailyActivity', coalesce((
      select jsonb_agg(to_jsonb(day_stats) order by day_stats.day)
      from (
        select date_trunc('day', viewed_at)::date as day, count(*) as views
        from public.visitor_page_views
        where viewed_at >= now() - interval '30 days'
        group by date_trunc('day', viewed_at)::date
      ) as day_stats
    ), '[]'::jsonb)
  );
end;
$function$;

revoke all on function public.get_visitor_analytics_summary()
  from public, anon;
grant execute on function public.get_visitor_analytics_summary()
  to authenticated;

create table if not exists private.visitor_analytics_maintenance (
  job_name text primary key,
  last_run_at timestamptz not null
);
revoke all on table private.visitor_analytics_maintenance
  from public, anon, authenticated, service_role;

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

  return v_deleted_count;
end;
$function$;

revoke all on function public.prune_visitor_analytics(integer)
  from public, anon, authenticated;
grant execute on function public.prune_visitor_analytics(integer)
  to service_role;

commit;
