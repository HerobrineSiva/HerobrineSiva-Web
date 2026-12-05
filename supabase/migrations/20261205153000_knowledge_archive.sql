begin;

-- 1. Extend public.knowledge_notes with hierarchical parent_id, description, and icon
-- while preserving all existing columns, constraints, and relationships.
alter table public.knowledge_notes
  add column if not exists parent_id uuid references public.knowledge_notes(id) on delete restrict,
  add column if not exists description text,
  add column if not exists icon text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.knowledge_notes'::regclass
      and conname = 'knowledge_notes_no_self_parent'
  ) then
    alter table public.knowledge_notes
      add constraint knowledge_notes_no_self_parent
      check (parent_id is distinct from id);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.knowledge_notes'::regclass
      and conname = 'knowledge_notes_description_length'
  ) then
    alter table public.knowledge_notes
      add constraint knowledge_notes_description_length
      check (description is null or char_length(description) <= 400);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.knowledge_notes'::regclass
      and conname = 'knowledge_notes_icon_length'
  ) then
    alter table public.knowledge_notes
      add constraint knowledge_notes_icon_length
      check (icon is null or char_length(icon) <= 40);
  end if;
end $$;

create index if not exists knowledge_notes_parent_order_idx
  on public.knowledge_notes (parent_id, sort_order, title);

-- 2. Prevent circular parent-child hierarchies at the database layer.
create or replace function private.prevent_knowledge_note_cycle()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_has_cycle boolean := false;
begin
  if new.parent_id is null then
    return new;
  end if;

  if new.parent_id = new.id then
    raise exception 'A knowledge branch cannot be its own parent.'
      using errcode = '23514';
  end if;

  with recursive ancestors as (
    select
      note.id,
      note.parent_id,
      array[note.id] as visited,
      1 as depth
    from public.knowledge_notes as note
    where note.id = new.parent_id

    union all

    select
      parent.id,
      parent.parent_id,
      ancestors.visited || parent.id,
      ancestors.depth + 1
    from public.knowledge_notes as parent
    join ancestors on ancestors.parent_id = parent.id
    where not (parent.id = any(ancestors.visited))
      and ancestors.depth < 64
  )
  select exists (
    select 1
    from ancestors
    where ancestors.id = new.id
  ) into v_has_cycle;

  if v_has_cycle then
    raise exception 'Circular knowledge hierarchy is not permitted.'
      using errcode = '23514';
  end if;

  return new;
end;
$function$;

drop trigger if exists knowledge_notes_prevent_cycle on public.knowledge_notes;
create trigger knowledge_notes_prevent_cycle
  before insert or update of parent_id on public.knowledge_notes
  for each row execute function private.prevent_knowledge_note_cycle();

-- 3. Recursive public ancestor eligibility check:
-- A node is publicly visible ONLY when it AND every ancestor up to the root
-- are visibility = 'public' and publication_state = 'published'.
create or replace function private.is_public_knowledge_branch(target_note_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  with recursive chain as (
    select
      note.id,
      note.parent_id,
      array[note.id] as visited,
      1 as depth
    from public.knowledge_notes as note
    where note.id = target_note_id
      and note.visibility = 'public'
      and note.publication_state = 'published'

    union all

    select
      parent.id,
      parent.parent_id,
      chain.visited || parent.id,
      chain.depth + 1
    from public.knowledge_notes as parent
    join chain on chain.parent_id = parent.id
    where parent.visibility = 'public'
      and parent.publication_state = 'published'
      and not (parent.id = any(chain.visited))
      and chain.depth < 64
  )
  select exists (
    select 1
    from chain
    where chain.parent_id is null
  );
$$;

revoke all on function private.is_public_knowledge_branch(uuid) from public;
grant execute on function private.is_public_knowledge_branch(uuid) to anon, authenticated;

-- Update public RLS policies on knowledge_notes, knowledge_tags, and skill_knowledge_notes
-- so unpublished/private ancestors hide their entire subtree.
drop policy if exists public_knowledge_notes_read on public.knowledge_notes;
create policy public_knowledge_notes_read on public.knowledge_notes
  for select to anon, authenticated
  using (
    visibility = 'public'
    and publication_state = 'published'
    and private.is_public_knowledge_branch(id)
  );

drop policy if exists public_knowledge_tags_read on public.knowledge_tags;
create policy public_knowledge_tags_read on public.knowledge_tags
  for select to anon, authenticated
  using (private.is_public_knowledge_branch(knowledge_note_id));

drop policy if exists public_skill_knowledge_notes_read on public.skill_knowledge_notes;
create policy public_skill_knowledge_notes_read on public.skill_knowledge_notes
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.skills as skill
      where skill.id = skill_knowledge_notes.skill_id
        and skill.visibility = 'public'
        and skill.publication_state = 'published'
        and skill.verification = 'verified'
    )
    and private.is_public_knowledge_branch(knowledge_note_id)
  );

drop policy if exists public_tags_read on public.tags;
create policy public_tags_read on public.tags
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.achievement_tags as relation
      join public.achievements as achievement on achievement.id = relation.achievement_id
      where relation.tag_id = tags.id
        and achievement.visibility = 'public'
        and achievement.publication_state = 'published'
        and achievement.verification = 'verified'
    )
    or exists (
      select 1 from public.project_tags as relation
      join public.projects as project on project.id = relation.project_id
      where relation.tag_id = tags.id
        and project.visibility = 'public'
        and project.publication_state = 'published'
    )
    or exists (
      select 1 from public.knowledge_tags as relation
      where relation.tag_id = tags.id
        and private.is_public_knowledge_branch(relation.knowledge_note_id)
    )
  );

-- 4. Create normalized public.knowledge_references table.
create table if not exists public.knowledge_references (
  id uuid primary key default gen_random_uuid(),
  knowledge_note_id uuid not null references public.knowledge_notes(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  url text not null check (char_length(url) between 1 and 2048 and url ~* '^https?://[^\s]+$'),
  resource_type text not null default 'article'
    check (resource_type in ('documentation', 'article', 'video', 'repository', 'paper', 'course', 'tool', 'other')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists knowledge_references_note_order_idx
  on public.knowledge_references (knowledge_note_id, sort_order, created_at);

drop trigger if exists knowledge_references_set_updated_at on public.knowledge_references;
create trigger knowledge_references_set_updated_at
  before update on public.knowledge_references
  for each row execute function private.set_updated_at();

alter table public.knowledge_references enable row level security;

revoke all on table public.knowledge_references from public, anon, authenticated;
grant select on table public.knowledge_references to anon, authenticated;
grant insert, update, delete on table public.knowledge_references to authenticated;

drop policy if exists admin_manage_knowledge_references on public.knowledge_references;
create policy admin_manage_knowledge_references on public.knowledge_references
  for all to authenticated
  using (private.is_admin())
  with check (private.is_admin());

drop policy if exists public_knowledge_references_read on public.knowledge_references;
create policy public_knowledge_references_read on public.knowledge_references
  for select to anon, authenticated
  using (private.is_public_knowledge_branch(knowledge_note_id));

-- 5. Transactional RPC: save a knowledge branch and synchronize its external references atomically.
create or replace function public.save_knowledge_branch_with_references(
  p_id uuid,
  p_parent_id uuid,
  p_slug text,
  p_title text,
  p_description text,
  p_icon text,
  p_body text,
  p_visibility public.record_visibility,
  p_publication_state public.publication_state,
  p_sort_order integer,
  p_references jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_note_id uuid;
  v_existing_published_at timestamptz;
  v_published_at timestamptz;
  v_ref jsonb;
  v_ref_id uuid;
  v_retained_ids uuid[] := '{}'::uuid[];
  v_idx integer := 0;
begin
  if v_user_id is null or not private.is_admin() then
    raise exception 'Authenticated administrator access is required.'
      using errcode = '42501';
  end if;

  if p_references is null or jsonb_typeof(p_references) <> 'array' then
    raise exception 'References payload must be a JSON array.'
      using errcode = '22023';
  end if;

  if p_id is not null then
    select note.published_at
    into v_existing_published_at
    from public.knowledge_notes as note
    where note.id = p_id
    for update;

    if not found then
      raise exception 'Knowledge branch not found.'
        using errcode = 'P0002';
    end if;

    v_published_at := case
      when p_publication_state = 'published' then coalesce(v_existing_published_at, now())
      else null
    end;

    update public.knowledge_notes
    set
      parent_id = p_parent_id,
      slug = p_slug,
      title = p_title,
      description = p_description,
      icon = p_icon,
      body = p_body,
      visibility = p_visibility,
      publication_state = p_publication_state,
      sort_order = p_sort_order,
      published_at = v_published_at
    where id = p_id
    returning id into v_note_id;
  else
    v_published_at := case
      when p_publication_state = 'published' then now()
      else null
    end;

    insert into public.knowledge_notes (
      parent_id,
      slug,
      title,
      description,
      icon,
      body,
      visibility,
      publication_state,
      sort_order,
      published_at
    )
    values (
      p_parent_id,
      p_slug,
      p_title,
      p_description,
      p_icon,
      p_body,
      p_visibility,
      p_publication_state,
      p_sort_order,
      v_published_at
    )
    returning id into v_note_id;
  end if;

  -- Collect retained reference IDs belonging to this branch
  for v_ref in select value from jsonb_array_elements(p_references)
  loop
    if (v_ref->>'id') is not null and (v_ref->>'id') <> '' then
      v_ref_id := (v_ref->>'id')::uuid;
      if exists (
        select 1 from public.knowledge_references as existing_ref
        where existing_ref.id = v_ref_id
          and existing_ref.knowledge_note_id = v_note_id
      ) then
        v_retained_ids := array_append(v_retained_ids, v_ref_id);
      end if;
    end if;
  end loop;

  delete from public.knowledge_references
  where knowledge_note_id = v_note_id
    and not (id = any(v_retained_ids));

  for v_ref in select value from jsonb_array_elements(p_references)
  loop
    v_ref_id := null;
    if (v_ref->>'id') is not null and (v_ref->>'id') <> '' then
      v_ref_id := (v_ref->>'id')::uuid;
    end if;

    if v_ref_id is not null and v_ref_id = any(v_retained_ids) then
      update public.knowledge_references
      set
        title = v_ref->>'title',
        url = v_ref->>'url',
        resource_type = v_ref->>'resourceType',
        sort_order = v_idx
      where id = v_ref_id
        and knowledge_note_id = v_note_id;
    else
      insert into public.knowledge_references (
        knowledge_note_id,
        title,
        url,
        resource_type,
        sort_order
      )
      values (
        v_note_id,
        v_ref->>'title',
        v_ref->>'url',
        v_ref->>'resourceType',
        v_idx
      );
    end if;

    v_idx := v_idx + 1;
  end loop;

  return v_note_id;
end;
$function$;

revoke all on function public.save_knowledge_branch_with_references(
  uuid, uuid, text, text, text, text, text,
  public.record_visibility, public.publication_state, integer, jsonb
) from public, anon;
grant execute on function public.save_knowledge_branch_with_references(
  uuid, uuid, text, text, text, text, text,
  public.record_visibility, public.publication_state, integer, jsonb
) to authenticated;

-- 6. Transactional RPC: move a branch and/or atomically reorder its complete sibling group.
create or replace function public.move_knowledge_branch(
  p_node_id uuid,
  p_new_parent_id uuid,
  p_ordered_target_ids uuid[] default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_expected_count bigint;
  v_matching_count bigint;
  v_distinct_count bigint;
begin
  if v_user_id is null or not private.is_admin() then
    raise exception 'Authenticated administrator access is required.'
      using errcode = '42501';
  end if;

  perform 1 from public.knowledge_notes where id = p_node_id for update;
  if not found then
    raise exception 'The knowledge branch to move was not found.'
      using errcode = 'P0002';
  end if;

  if p_new_parent_id is not null then
    perform 1 from public.knowledge_notes where id = p_new_parent_id for update;
    if not found then
      raise exception 'The target parent branch does not exist.'
        using errcode = '23503';
    end if;
  end if;

  update public.knowledge_notes
  set parent_id = p_new_parent_id
  where id = p_node_id;

  if p_ordered_target_ids is not null then
    select count(*), count(distinct item_id)
    into v_matching_count, v_distinct_count
    from unnest(p_ordered_target_ids) as item_id;

    if v_matching_count = 0 or v_matching_count <> v_distinct_count then
      raise exception 'Duplicate or empty sibling ordering list.'
        using errcode = '22023';
    end if;

    select count(*)
    into v_expected_count
    from public.knowledge_notes as sibling
    where sibling.parent_id is not distinct from p_new_parent_id;

    select count(*)
    into v_matching_count
    from public.knowledge_notes as sibling
    where sibling.parent_id is not distinct from p_new_parent_id
      and sibling.id = any(p_ordered_target_ids);

    if v_matching_count <> v_expected_count
       or v_matching_count <> v_distinct_count then
      raise exception 'Sibling ordering list must exactly match all branches under the target parent.'
        using errcode = '22023';
    end if;

    update public.knowledge_notes as note
    set sort_order = ordered.new_order - 1
    from unnest(p_ordered_target_ids) with ordinality as ordered(id, new_order)
    where note.id = ordered.id
      and note.parent_id is not distinct from p_new_parent_id;
  end if;
end;
$function$;

revoke all on function public.move_knowledge_branch(uuid, uuid, uuid[]) from public, anon;
grant execute on function public.move_knowledge_branch(uuid, uuid, uuid[]) to authenticated;

commit;
