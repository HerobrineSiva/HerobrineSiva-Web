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
  if p_path is null
     or pg_catalog.char_length(p_path) > 2048
     or pg_catalog.left(p_path, 1) <> '/'
     or pg_catalog.left(p_path, 2) = '//'
     or pg_catalog.strpos(p_path, '?') > 0
     or pg_catalog.strpos(p_path, '#') > 0
     or pg_catalog.strpos(p_path, '\') > 0
     or p_path ~ '[\x00-\x1f\x7f]' then
    return null;
  end if;

  v_path := case
    when p_path = '/' then '/'
    else pg_catalog.regexp_replace(p_path, '/+$', '')
  end;

  return case
    when v_path in (
      '/', '/achievements', '/certificates', '/hall-of-fame',
      '/knowledge', '/privacy', '/profile', '/projects', '/skills'
    ) then v_path
    when v_path = '/achievements/[achievement]'
      or v_path ~* '^/achievements/[a-z0-9][a-z0-9_-]{0,99}$'
      then '/achievements/[achievement]'
    when v_path = '/certificates/[certificate]'
      or v_path ~* '^/certificates/[a-z0-9][a-z0-9_-]{0,99}$'
      then '/certificates/[certificate]'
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
    when '/certificates' then 'Certificates'
    when '/certificates/[certificate]' then 'Certificate details'
    when '/hall-of-fame' then 'Hall of Fame'
    when '/knowledge' then 'Knowledge'
    when '/knowledge/[article]' then 'Knowledge article'
    when '/privacy' then 'Privacy'
    when '/profile' then 'Profile'
    when '/projects' then 'Projects'
    when '/projects/[project]' then 'Project details'
    when '/skills' then 'Skills'
    when '/skills/[skill]' then 'Skill details'
    else null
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
  v_existing_page_path text;
  v_existing_page_title text;
  v_existing_sequence_number integer;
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
       '/certificates', '/certificates/[certificate]',
       '/hall-of-fame', '/knowledge', '/knowledge/[article]',
       '/privacy', '/profile', '/projects', '/projects/[project]',
       '/skills', '/skills/[skill]'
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

  select session_id, visitor_id, page_path, page_title, sequence_number
  into v_existing_session_id, v_existing_visitor_id, v_existing_page_path,
       v_existing_page_title, v_existing_sequence_number
  from public.visitor_page_views
  where request_id = p_request_id;

  if found then
    if v_existing_visitor_id <> p_visitor_id
       or v_existing_session_id <> p_session_id
       or v_existing_page_path <> p_page_path
       or v_existing_page_title <> p_page_title then
      raise exception 'Page-view request does not match its original event.'
        using errcode = '42501';
    end if;
    return pg_catalog.jsonb_build_object(
      'session_id', v_existing_session_id,
      'sequence_number', v_existing_sequence_number,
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

revoke all on function private.safe_visitor_route(text)
  from public, anon, authenticated, service_role;
revoke all on function private.safe_visitor_title(text)
  from public, anon, authenticated, service_role;
revoke all on function public.record_visitor_page_view(
  uuid, uuid, text, text, uuid
) from public, anon, authenticated;
grant execute on function public.record_visitor_page_view(
  uuid, uuid, text, text, uuid
) to service_role;

commit;
