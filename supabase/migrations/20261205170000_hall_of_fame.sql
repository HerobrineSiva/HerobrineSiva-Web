begin;

create table public.hall_of_fame_posts (
  id uuid primary key default gen_random_uuid(),
  title text check (title is null or char_length(btrim(title)) between 1 and 160),
  body text not null check (char_length(btrim(body)) between 1 and 10000),
  visibility public.record_visibility not null default 'private',
  publication_state public.publication_state not null default 'draft',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (publication_state = 'published' and visibility = 'public' and published_at is not null)
    or (publication_state <> 'published' and visibility = 'private' and published_at is null)
  )
);

create index hall_of_fame_posts_publication_idx
  on public.hall_of_fame_posts (published_at desc, id desc)
  where visibility = 'public' and publication_state = 'published';

create trigger hall_of_fame_posts_set_updated_at
  before update on public.hall_of_fame_posts
  for each row execute function private.set_updated_at();

create table public.hall_of_fame_post_media (
  post_id uuid not null references public.hall_of_fame_posts(id) on delete cascade,
  media_id uuid not null references public.media(id) on delete cascade,
  sort_order integer not null check (sort_order between 0 and 4),
  created_at timestamptz not null default now(),
  primary key (post_id, media_id),
  unique (post_id, sort_order)
);

create index hall_of_fame_post_media_media_idx
  on public.hall_of_fame_post_media (media_id, post_id);

alter table public.hall_of_fame_posts enable row level security;
alter table public.hall_of_fame_post_media enable row level security;

revoke all on table public.hall_of_fame_posts from public, anon, authenticated;
revoke all on table public.hall_of_fame_post_media from public, anon, authenticated;

grant select on table public.hall_of_fame_posts to authenticated;
grant delete on table public.hall_of_fame_posts to authenticated;
grant select on table public.hall_of_fame_post_media to authenticated;

create policy hall_of_fame_posts_owner_manage
  on public.hall_of_fame_posts for all to authenticated
  using (private.is_owner()) with check (private.is_owner());

create policy hall_of_fame_post_media_owner_manage
  on public.hall_of_fame_post_media for all to authenticated
  using (private.is_owner()) with check (private.is_owner());

create or replace function private.can_read_archive_media(bucket_name text, object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.media as file
    where file.storage_bucket = bucket_name
      and file.storage_path = object_name
      and file.state = 'ready'
      and (
        (
          file.visibility = 'public'
          and (
            exists (
              select 1 from public.achievement_media as relation
              join public.achievements as record on record.id = relation.achievement_id
              where relation.media_id = file.id and record.visibility = 'public'
                and record.publication_state = 'published' and record.verification = 'verified'
            )
            or exists (
              select 1 from public.certificate_media as relation
              join public.certificates as record on record.id = relation.certificate_id
              where relation.media_id = file.id and record.visibility = 'public'
                and record.publication_state = 'published' and record.verification = 'verified'
            )
            or exists (
              select 1 from public.project_media as relation
              join public.projects as record on record.id = relation.project_id
              where relation.media_id = file.id and record.visibility = 'public'
                and record.publication_state = 'published'
            )
            or exists (
              select 1
              from public.profile_studio_configs as studio
              join public.profiles as profile on profile.id = studio.profile_id
              where studio.published_avatar_media_id = file.id
                and profile.slug = 'herobrinesiva'
                and profile.visibility = 'public'
                and profile.publication_state = 'published'
            )
          )
        )
        or exists (
          select 1
          from public.hall_of_fame_post_media as relation
          join public.hall_of_fame_posts as post on post.id = relation.post_id
          where relation.media_id = file.id
            and file.media_type = 'image'
            and file.mime_type in ('image/jpeg', 'image/png', 'image/webp')
            and file.storage_path ~ '^gallery/[0-9]{4}/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.](jpg|png|webp)$'
            and post.visibility = 'public'
            and post.publication_state = 'published'
        )
      )
  );
$$;

create or replace function public.get_hall_of_fame_feed(
  p_before_published_at timestamptz default null,
  p_before_id uuid default null,
  p_limit integer default 9
)
returns table (
  id uuid,
  title text,
  body text,
  published_at timestamptz,
  images jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if (p_before_published_at is null) <> (p_before_id is null) then
    raise exception 'Both pagination cursor values are required.'
      using errcode = '22023';
  end if;
  if p_limit < 1 or p_limit > 20 then
    raise exception 'Page size must be between 1 and 20.'
      using errcode = '22023';
  end if;

  return query
  select
    post.id,
    post.title,
    post.body,
    post.published_at,
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'storage_path', file.storage_path,
            'alt_text', file.alt_text,
            'sort_order', relation.sort_order
          ) order by relation.sort_order
        )
        from public.hall_of_fame_post_media as relation
        join public.media as file on file.id = relation.media_id
        where relation.post_id = post.id
          and file.state = 'ready'
          and file.media_type = 'image'
          and file.mime_type in ('image/jpeg', 'image/png', 'image/webp')
          and file.storage_path ~ '^gallery/[0-9]{4}/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.](jpg|png|webp)$'
          and file.storage_bucket = 'archive-private'
      ),
      '[]'::jsonb
    )
  from public.hall_of_fame_posts as post
  where post.visibility = 'public'
    and post.publication_state = 'published'
    and (
      p_before_published_at is null
      or (post.published_at, post.id) < (p_before_published_at, p_before_id)
    )
  order by post.published_at desc, post.id desc
  limit p_limit;
end;
$function$;

create or replace function public.save_hall_of_fame_post(
  p_id uuid,
  p_title text,
  p_body text,
  p_publication_state public.publication_state,
  p_media_ids uuid[] default '{}'::uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_post_id uuid;
  v_published_at timestamptz;
  v_media_count bigint;
  v_distinct_count bigint;
begin
  if v_user_id is null or not private.is_owner() then
    raise exception 'Authenticated owner access is required.'
      using errcode = '42501';
  end if;
  if p_publication_state not in ('draft', 'published') then
    raise exception 'Invalid Hall of Fame publication state.'
      using errcode = '22023';
  end if;
  if p_title is not null and char_length(btrim(p_title)) > 160 then
    raise exception 'Post title must be 160 characters or fewer.'
      using errcode = '22023';
  end if;
  if p_body is null or char_length(btrim(p_body)) not between 1 and 10000 then
    raise exception 'Post story must be between 1 and 10000 characters.'
      using errcode = '22023';
  end if;
  if p_media_ids is null or cardinality(p_media_ids) > 5 then
    raise exception 'A post can contain at most five photographs.'
      using errcode = '22023';
  end if;
  if p_publication_state = 'published' and cardinality(p_media_ids) = 0 then
    raise exception 'A published Hall of Fame post requires at least one photograph.'
      using errcode = '22023';
  end if;

  select count(*), count(distinct media_id)
  into v_media_count, v_distinct_count
  from unnest(p_media_ids) as selected(media_id);
  if v_media_count <> v_distinct_count then
    raise exception 'Duplicate photographs are not permitted.'
      using errcode = '22023';
  end if;

  select count(*)
  into v_media_count
  from public.media as file
  where file.id = any(p_media_ids)
    and file.storage_bucket = 'archive-private'
    and file.media_type = 'image'
    and file.mime_type in ('image/jpeg', 'image/png', 'image/webp')
    and file.storage_path ~ '^gallery/[0-9]{4}/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.](jpg|png|webp)$'
    and file.state = 'ready';
  if v_media_count <> cardinality(p_media_ids) then
    raise exception 'One or more selected photographs are unavailable.'
      using errcode = '23503';
  end if;

  if p_id is not null then
    select post.published_at
    into v_published_at
    from public.hall_of_fame_posts as post
    where post.id = p_id
    for update;
    if not found then
      raise exception 'Hall of Fame post not found.'
        using errcode = 'P0002';
    end if;

    update public.hall_of_fame_posts
    set
      title = nullif(btrim(p_title), ''),
      body = btrim(p_body),
      visibility = case when p_publication_state = 'published' then 'public'::public.record_visibility else 'private'::public.record_visibility end,
      publication_state = p_publication_state,
      published_at = case
        when p_publication_state = 'published' then coalesce(v_published_at, now())
        else null
      end
    where id = p_id
    returning id into v_post_id;
  else
    insert into public.hall_of_fame_posts (
      title, body, visibility, publication_state, published_at
    )
    values (
      nullif(btrim(p_title), ''),
      btrim(p_body),
      case when p_publication_state = 'published' then 'public'::public.record_visibility else 'private'::public.record_visibility end,
      p_publication_state,
      case when p_publication_state = 'published' then now() else null end
    )
    returning id into v_post_id;
  end if;

  delete from public.hall_of_fame_post_media where post_id = v_post_id;
  insert into public.hall_of_fame_post_media (post_id, media_id, sort_order)
  select v_post_id, selected.media_id, (selected.ordinality - 1)::integer
  from unnest(p_media_ids) with ordinality as selected(media_id, ordinality);

  return v_post_id;
end;
$function$;

create or replace function public.set_hall_of_fame_post_state(
  p_post_id uuid,
  p_publication_state public.publication_state
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_existing_published_at timestamptz;
begin
  if auth.uid() is null or not private.is_owner() then
    raise exception 'Authenticated owner access is required.'
      using errcode = '42501';
  end if;
  if p_publication_state not in ('draft', 'published') then
    raise exception 'Invalid Hall of Fame publication state.'
      using errcode = '22023';
  end if;

  select post.published_at into v_existing_published_at
  from public.hall_of_fame_posts as post
  where post.id = p_post_id
  for update;
  if not found then
    raise exception 'Hall of Fame post not found.'
      using errcode = 'P0002';
  end if;

  if p_publication_state = 'published' and not exists (
    select 1
    from public.hall_of_fame_post_media as relation
    join public.media as file on file.id = relation.media_id
    where relation.post_id = p_post_id
      and file.storage_bucket = 'archive-private'
      and file.media_type = 'image'
      and file.mime_type in ('image/jpeg', 'image/png', 'image/webp')
      and file.storage_path ~ '^gallery/[0-9]{4}/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}[.](jpg|png|webp)$'
      and file.state = 'ready'
  ) then
    raise exception 'A published Hall of Fame post requires at least one ready photograph.'
      using errcode = '22023';
  end if;

  update public.hall_of_fame_posts
  set
    publication_state = p_publication_state,
    visibility = case when p_publication_state = 'published' then 'public'::public.record_visibility else 'private'::public.record_visibility end,
    published_at = case
      when p_publication_state = 'published' then coalesce(v_existing_published_at, now())
      else null
    end
  where id = p_post_id;
end;
$function$;

revoke all on function public.get_hall_of_fame_feed(timestamptz, uuid, integer) from public;
revoke all on function public.save_hall_of_fame_post(uuid, text, text, public.publication_state, uuid[]) from public;
revoke all on function public.set_hall_of_fame_post_state(uuid, public.publication_state) from public;

grant execute on function public.get_hall_of_fame_feed(timestamptz, uuid, integer) to anon, authenticated;
grant execute on function public.save_hall_of_fame_post(uuid, text, text, public.publication_state, uuid[]) to authenticated;
grant execute on function public.set_hall_of_fame_post_state(uuid, public.publication_state) to authenticated;

commit;
