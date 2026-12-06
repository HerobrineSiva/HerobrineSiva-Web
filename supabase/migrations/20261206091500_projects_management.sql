begin;

-- Transactional save for a project and its categories, technologies, case study, and ordered media.
create or replace function public.save_project_with_relations(
  p_id uuid,
  p_slug text,
  p_title text,
  p_summary text,
  p_overview text,
  p_status text,
  p_year integer,
  p_source_url text,
  p_demo_url text,
  p_visibility public.record_visibility,
  p_publication_state public.publication_state,
  p_featured boolean,
  p_sort_order integer,
  p_categories text[] default '{}'::text[],
  p_technologies text[] default '{}'::text[],
  p_challenge text default null,
  p_approach text default null,
  p_outcome text default null,
  p_lessons_learned text default null,
  p_media_ids uuid[] default '{}'::uuid[]
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_project_id uuid;
  v_existing_published_at timestamptz;
  v_media_count bigint;
  v_distinct_media_count bigint;
  v_is_publicly_published boolean;
  v_old_media_ids uuid[];
begin
  if auth.uid() is null or not private.is_admin() then
    raise exception 'Authenticated administrator access is required.'
      using errcode = '42501';
  end if;

  if p_status not in ('in_progress', 'complete', 'on_hold') then
    raise exception 'Invalid project status.'
      using errcode = '22023';
  end if;

  if p_publication_state = 'published' and p_visibility <> 'public' then
    raise exception 'Published projects must have public visibility.'
      using errcode = '22023';
  end if;

  if p_media_ids is null or cardinality(p_media_ids) > 6 then
    raise exception 'A project can include at most six images.'
      using errcode = '22023';
  end if;

  select count(*), count(distinct media_id)
  into v_media_count, v_distinct_media_count
  from unnest(p_media_ids) as selected(media_id);
  if v_media_count <> v_distinct_media_count then
    raise exception 'Duplicate project images are not permitted.'
      using errcode = '22023';
  end if;

  if cardinality(p_media_ids) > 0 then
    select count(*)
    into v_media_count
    from public.media as file
    where file.id = any(p_media_ids)
      and file.storage_bucket = 'archive-private'
      and file.media_type = 'image'
      and file.mime_type in ('image/jpeg', 'image/png', 'image/webp')
      and file.state = 'ready';
    if v_media_count <> cardinality(p_media_ids) then
      raise exception 'One or more selected project images are unavailable.'
        using errcode = '23503';
    end if;
  end if;

  v_is_publicly_published := (p_publication_state = 'published' and p_visibility = 'public');

  if p_id is not null then
    select project.published_at
    into v_existing_published_at
    from public.projects as project
    where project.id = p_id
    for update;

    if not found then
      raise exception 'Project not found.'
        using errcode = 'P0002';
    end if;

    select coalesce(array_agg(relation.media_id), '{}'::uuid[])
    into v_old_media_ids
    from public.project_media as relation
    where relation.project_id = p_id;

    update public.projects
    set
      slug = btrim(p_slug),
      title = btrim(p_title),
      summary = btrim(p_summary),
      overview = btrim(p_overview),
      status = p_status,
      year = p_year,
      source_url = nullif(btrim(p_source_url), ''),
      demo_url = nullif(btrim(p_demo_url), ''),
      visibility = p_visibility,
      publication_state = p_publication_state,
      featured = coalesce(p_featured, false),
      sort_order = coalesce(p_sort_order, 0),
      published_at = case
        when v_is_publicly_published then coalesce(v_existing_published_at, now())
        else null
      end
    where id = p_id
    returning id into v_project_id;
  else
    v_old_media_ids := '{}'::uuid[];
    insert into public.projects (
      slug,
      title,
      summary,
      overview,
      status,
      year,
      source_url,
      demo_url,
      visibility,
      publication_state,
      featured,
      sort_order,
      published_at
    )
    values (
      btrim(p_slug),
      btrim(p_title),
      btrim(p_summary),
      btrim(p_overview),
      p_status,
      p_year,
      nullif(btrim(p_source_url), ''),
      nullif(btrim(p_demo_url), ''),
      p_visibility,
      p_publication_state,
      coalesce(p_featured, false),
      coalesce(p_sort_order, 0),
      case when v_is_publicly_published then now() else null end
    )
    returning id into v_project_id;
  end if;

  delete from public.project_categories where project_id = v_project_id;
  if p_categories is not null and cardinality(p_categories) > 0 then
    insert into public.project_categories (project_id, category, sort_order)
    select v_project_id, selected.category, (selected.ordinality - 1)::integer
    from unnest(p_categories) with ordinality as selected(category, ordinality);
  end if;

  delete from public.project_technologies where project_id = v_project_id;
  if p_technologies is not null and cardinality(p_technologies) > 0 then
    insert into public.project_technologies (project_id, label, sort_order)
    select v_project_id, btrim(selected.label), (selected.ordinality - 1)::integer
    from unnest(p_technologies) with ordinality as selected(label, ordinality)
    where btrim(selected.label) <> '';
  end if;

  if nullif(btrim(p_challenge), '') is not null
     or nullif(btrim(p_approach), '') is not null
     or nullif(btrim(p_outcome), '') is not null
     or nullif(btrim(p_lessons_learned), '') is not null then
    insert into public.project_case_studies (
      project_id, challenge, approach, outcome, lessons_learned
    )
    values (
      v_project_id,
      nullif(btrim(p_challenge), ''),
      nullif(btrim(p_approach), ''),
      nullif(btrim(p_outcome), ''),
      nullif(btrim(p_lessons_learned), '')
    )
    on conflict (project_id) do update
    set
      challenge = excluded.challenge,
      approach = excluded.approach,
      outcome = excluded.outcome,
      lessons_learned = excluded.lessons_learned;
  else
    delete from public.project_case_studies where project_id = v_project_id;
  end if;

  delete from public.project_media where project_id = v_project_id;
  if cardinality(p_media_ids) > 0 then
    insert into public.project_media (project_id, media_id, purpose, sort_order)
    select
      v_project_id,
      selected.media_id,
      case when selected.ordinality = 1 then 'cover' else 'gallery' end,
      (selected.ordinality - 1)::integer
    from unnest(p_media_ids) with ordinality as selected(media_id, ordinality);
  end if;

  -- Sync media visibility for attached project images.
  if cardinality(p_media_ids) > 0 then
    update public.media
    set visibility = case when v_is_publicly_published then 'public'::public.record_visibility else 'private'::public.record_visibility end
    where id = any(p_media_ids);
  end if;

  -- Demote detached project media back to private when unused by other published records.
  if cardinality(v_old_media_ids) > 0 then
    update public.media as file
    set visibility = 'private'::public.record_visibility
    where file.id = any(v_old_media_ids)
      and not (file.id = any(p_media_ids))
      and not exists (
        select 1 from public.project_media as pm
        join public.projects as p on p.id = pm.project_id
        where pm.media_id = file.id and p.visibility = 'public' and p.publication_state = 'published'
      )
      and not exists (
        select 1 from public.achievement_media as am
        join public.achievements as a on a.id = am.achievement_id
        where am.media_id = file.id and a.visibility = 'public' and a.publication_state = 'published'
      )
      and not exists (
        select 1 from public.certificate_media as cm
        join public.certificates as c on c.id = cm.certificate_id
        where cm.media_id = file.id and c.visibility = 'public' and c.publication_state = 'published'
      );
  end if;

  return v_project_id;
end;
$function$;

create or replace function public.set_project_publication_state(
  p_project_id uuid,
  p_publication_state public.publication_state
)
returns void
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_existing_published_at timestamptz;
  v_next_visibility public.record_visibility;
  v_media_ids uuid[];
begin
  if auth.uid() is null or not private.is_admin() then
    raise exception 'Authenticated administrator access is required.'
      using errcode = '42501';
  end if;

  select project.published_at
  into v_existing_published_at
  from public.projects as project
  where project.id = p_project_id
  for update;

  if not found then
    raise exception 'Project not found.'
      using errcode = 'P0002';
  end if;

  v_next_visibility := case
    when p_publication_state = 'published' then 'public'::public.record_visibility
    else 'private'::public.record_visibility
  end;

  update public.projects
  set
    publication_state = p_publication_state,
    visibility = v_next_visibility,
    published_at = case
      when p_publication_state = 'published' then coalesce(v_existing_published_at, now())
      else null
    end
  where id = p_project_id;

  select coalesce(array_agg(relation.media_id), '{}'::uuid[])
  into v_media_ids
  from public.project_media as relation
  where relation.project_id = p_project_id;

  if cardinality(v_media_ids) > 0 then
    update public.media as file
    set visibility = case
      when p_publication_state = 'published' then 'public'::public.record_visibility
      else 'private'::public.record_visibility
    end
    where file.id = any(v_media_ids);
  end if;
end;
$function$;

revoke all on function public.save_project_with_relations(
  uuid, text, text, text, text, text, integer, text, text,
  public.record_visibility, public.publication_state, boolean, integer,
  text[], text[], text, text, text, text, uuid[]
) from public;

revoke all on function public.set_project_publication_state(
  uuid, public.publication_state
) from public;

grant execute on function public.save_project_with_relations(
  uuid, text, text, text, text, text, integer, text, text,
  public.record_visibility, public.publication_state, boolean, integer,
  text[], text[], text, text, text, text, uuid[]
) to authenticated;

grant execute on function public.set_project_publication_state(
  uuid, public.publication_state
) to authenticated;

commit;
