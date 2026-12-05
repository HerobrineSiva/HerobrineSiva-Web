begin;

-- 1. Dedicated table for Identity Studio draft & published profile configurations.
-- Draft state and draft avatar media remain private to the authenticated owner/admin.
create table if not exists public.profile_studio_configs (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  draft_config jsonb not null check (jsonb_typeof(draft_config) = 'object'),
  published_config jsonb check (published_config is null or jsonb_typeof(published_config) = 'object'),
  draft_avatar_media_id uuid references public.media(id) on delete set null,
  published_avatar_media_id uuid references public.media(id) on delete set null,
  draft_version integer not null default 1 check (draft_version >= 1),
  published_version integer not null default 0 check (published_version >= 0),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists profile_studio_configs_set_updated_at on public.profile_studio_configs;
create trigger profile_studio_configs_set_updated_at
  before update on public.profile_studio_configs
  for each row execute function private.set_updated_at();

alter table public.profile_studio_configs enable row level security;

revoke all on table public.profile_studio_configs from public, anon, authenticated;
grant select, insert, update, delete on table public.profile_studio_configs to authenticated;

drop policy if exists admin_manage_profile_studio_configs on public.profile_studio_configs;
create policy admin_manage_profile_studio_configs on public.profile_studio_configs
  for all to authenticated
  using (private.is_admin())
  with check (private.is_admin());

-- 2. Allow public reads in archive-private ONLY for the currently published profile avatar
-- when the media row itself is ready + public and the canonical profile is public + published.
-- Draft avatar images remain visibility = 'private' and are never readable publicly.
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
      and file.visibility = 'public'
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
  );
$$;

-- 3. Public RPC returning ONLY the published Identity Studio configuration and published avatar.
-- Never returns draft_config or draft_avatar_media_id.
create or replace function public.get_public_profile_studio()
returns table (
  profile_id uuid,
  slug text,
  display_name text,
  biography text,
  published_config jsonb,
  published_version integer,
  published_at timestamptz,
  avatar_media_id uuid,
  avatar_storage_path text,
  avatar_mime_type text,
  avatar_alt_text text,
  avatar_original_filename text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    profile.id as profile_id,
    profile.slug,
    profile.display_name,
    profile.biography,
    studio.published_config,
    coalesce(studio.published_version, 0) as published_version,
    studio.published_at,
    file.id as avatar_media_id,
    file.storage_path as avatar_storage_path,
    file.mime_type as avatar_mime_type,
    file.alt_text as avatar_alt_text,
    file.original_filename as avatar_original_filename
  from public.profiles as profile
  left join public.profile_studio_configs as studio
    on studio.profile_id = profile.id
  left join public.media as file
    on file.id = studio.published_avatar_media_id
    and file.state = 'ready'
    and file.visibility = 'public'
    and file.media_type = 'image'
  where profile.slug = 'herobrinesiva'
    and profile.visibility = 'public'
    and profile.publication_state = 'published'
  limit 1;
$$;

revoke all on function public.get_public_profile_studio() from public;
grant execute on function public.get_public_profile_studio() to anon, authenticated;

-- 4. Transactional owner-only publishing RPC with fresh TOTP verification and optimistic concurrency.
create or replace function public.publish_profile_studio(p_expected_draft_version integer)
returns table (
  profile_id uuid,
  draft_version integer,
  published_version integer,
  published_at timestamptz
)
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_jwt jsonb;
  v_aal text;
  v_now_epoch numeric;
  v_has_fresh_totp boolean := false;
  v_owner_count bigint;
  v_canonical_owner_id uuid;
  v_profile_id uuid;
  v_owner_profile_id uuid;
  v_draft_config jsonb;
  v_draft_avatar_id uuid;
  v_prev_published_avatar_id uuid;
  v_current_draft_version integer;
  v_current_published_version integer;
  v_display_name text;
  v_biography text;
  v_media_type text;
  v_media_state public.media_state;
  v_new_draft_version integer;
  v_new_published_version integer;
  v_published_at timestamptz := now();
begin
  if v_user_id is null or not private.is_admin() then
    raise exception 'An active authenticated owner is required.'
      using errcode = '42501';
  end if;

  select count(*)
  into v_owner_count
  from public.users as app_user
  where app_user.role = 'owner'
    and app_user.disabled_at is null;

  if v_owner_count <> 1 then
    raise exception 'Exactly one active owner is required to publish the profile.'
      using errcode = '42501';
  end if;

  select app_user.id
  into v_canonical_owner_id
  from public.users as app_user
  where app_user.role = 'owner'
    and app_user.disabled_at is null
  for update;

  if v_canonical_owner_id is null or v_canonical_owner_id <> v_user_id then
    raise exception 'Only the designated active owner can publish this profile.'
      using errcode = '42501';
  end if;

  v_jwt := auth.jwt();
  if v_jwt is null or jsonb_typeof(v_jwt) <> 'object' then
    raise exception 'Authentication claims could not be verified.'
      using errcode = '42501';
  end if;

  v_aal := v_jwt->>'aal';
  if v_aal is distinct from 'aal2' then
    raise exception 'AAL2 authentication is required.'
      using errcode = '42501';
  end if;

  if jsonb_typeof(v_jwt->'amr') <> 'array' then
    raise exception 'Authentication method references are missing or invalid.'
      using errcode = '42501';
  end if;

  v_now_epoch := extract(epoch from clock_timestamp());
  select exists (
    select 1
    from jsonb_array_elements(v_jwt->'amr') as entry
    where jsonb_typeof(entry) = 'object'
      and entry->>'method' = 'totp'
      and jsonb_typeof(entry->'timestamp') = 'number'
      and (entry->>'timestamp')::numeric is not null
      and (v_now_epoch - (entry->>'timestamp')::numeric) >= -15
      and (v_now_epoch - (entry->>'timestamp')::numeric) <= 120
  ) into v_has_fresh_totp;

  if not v_has_fresh_totp then
    raise exception 'Fresh TOTP authentication within the last 2 minutes is required.'
      using errcode = '42501';
  end if;

  select profile.id
  into v_profile_id
  from public.profiles as profile
  where profile.slug = 'herobrinesiva'
    and profile.visibility = 'public'
    and profile.publication_state = 'published'
  limit 1;

  if v_profile_id is null then
    raise exception 'The canonical public profile record was not found.'
      using errcode = 'P0002';
  end if;

  select owner.profile_id
  into v_owner_profile_id
  from public.profile_owners as owner
  where owner.user_id = v_user_id;

  if v_owner_profile_id is null or v_owner_profile_id <> v_profile_id then
    raise exception 'Authenticated owner does not match the canonical profile.'
      using errcode = '42501';
  end if;

  select
    studio.draft_config,
    studio.draft_avatar_media_id,
    studio.published_avatar_media_id,
    studio.draft_version,
    studio.published_version
  into
    v_draft_config,
    v_draft_avatar_id,
    v_prev_published_avatar_id,
    v_current_draft_version,
    v_current_published_version
  from public.profile_studio_configs as studio
  where studio.profile_id = v_profile_id
  for update;

  if not found then
    raise exception 'No Identity Studio draft exists to publish.'
      using errcode = 'P0002';
  end if;

  if p_expected_draft_version is null or v_current_draft_version <> p_expected_draft_version then
    raise exception 'The Identity Studio draft changed concurrently. Reload before publishing.'
      using errcode = '40001';
  end if;

  v_display_name := nullif(btrim(v_draft_config->'identity'->>'displayName'), '');
  if v_display_name is null or char_length(v_display_name) > 80 then
    raise exception 'A valid display name (1 to 80 characters) is required before publishing.'
      using errcode = '23514';
  end if;

  v_biography := nullif(btrim(v_draft_config->'identity'->>'biography'), '');

  if v_draft_avatar_id is not null then
    select file.media_type, file.state
    into v_media_type, v_media_state
    from public.media as file
    where file.id = v_draft_avatar_id
    for update;

    if not found or v_media_type <> 'image' or v_media_state <> 'ready' then
      raise exception 'The selected draft profile picture is unavailable or not a ready image.'
        using errcode = '23514';
    end if;

    update public.media
    set visibility = 'public'
    where id = v_draft_avatar_id;
  end if;

  if v_prev_published_avatar_id is not null
     and v_prev_published_avatar_id is distinct from v_draft_avatar_id then
    update public.media as file
    set visibility = 'private'
    where file.id = v_prev_published_avatar_id
      and not exists (select 1 from public.achievement_media where media_id = file.id)
      and not exists (select 1 from public.certificate_media where media_id = file.id)
      and not exists (select 1 from public.project_media where media_id = file.id);
  end if;

  update public.profiles
  set
    display_name = v_display_name,
    biography = v_biography
  where id = v_profile_id;

  v_new_draft_version := v_current_draft_version + 1;
  v_new_published_version := v_current_published_version + 1;

  update public.profile_studio_configs
  set
    published_config = v_draft_config,
    published_avatar_media_id = v_draft_avatar_id,
    draft_version = v_new_draft_version,
    published_version = v_new_published_version,
    published_at = v_published_at
  where profile_id = v_profile_id;

  return query select v_profile_id, v_new_draft_version, v_new_published_version, v_published_at;
end;
$function$;

revoke all on function public.publish_profile_studio(integer) from public, anon;
grant execute on function public.publish_profile_studio(integer) to authenticated;

-- 5. Keep initialize_owner_profile() compatible when profiles.display_name is customized
-- while preserving the immutable canonical slug ('herobrinesiva') and all security gates.
create or replace function public.initialize_owner_profile()
returns uuid
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_jwt jsonb;
  v_aal text;
  v_now_epoch numeric;
  v_has_fresh_totp boolean := false;
  v_owner_count bigint;
  v_canonical_owner_id uuid;
  v_profile_id uuid;
  v_owner_profile_id uuid;
  v_profile_owner_id uuid;
  v_profile_slug text;
  v_display_name text;
  v_visibility public.record_visibility;
  v_publication_state public.publication_state;
begin
  if v_user_id is null or not private.is_admin() then
    raise exception 'An active authenticated owner is required.'
      using errcode = '42501';
  end if;

  select count(*)
  into v_owner_count
  from public.users as app_user
  where app_user.role = 'owner'
    and app_user.disabled_at is null;

  if v_owner_count <> 1 then
    raise exception 'Exactly one active owner is required to initialize the profile.'
      using errcode = '42501';
  end if;

  select app_user.id
  into v_canonical_owner_id
  from public.users as app_user
  where app_user.role = 'owner'
    and app_user.disabled_at is null
  for update;

  select count(*)
  into v_owner_count
  from public.users as app_user
  where app_user.role = 'owner'
    and app_user.disabled_at is null;

  if v_owner_count <> 1 then
    raise exception 'Exactly one active owner is required to initialize the profile.'
      using errcode = '42501';
  end if;

  if v_canonical_owner_id is null or v_canonical_owner_id <> v_user_id then
    raise exception 'Only the designated active owner can initialize this profile.'
      using errcode = '42501';
  end if;

  v_jwt := auth.jwt();
  if v_jwt is null or jsonb_typeof(v_jwt) <> 'object' then
    raise exception 'Authentication claims could not be verified.'
      using errcode = '42501';
  end if;

  v_aal := v_jwt->>'aal';
  if v_aal is distinct from 'aal2' then
    raise exception 'AAL2 authentication is required.'
      using errcode = '42501';
  end if;

  if jsonb_typeof(v_jwt->'amr') <> 'array' then
    raise exception 'Authentication method references are missing or invalid.'
      using errcode = '42501';
  end if;

  v_now_epoch := extract(epoch from clock_timestamp());

  select exists (
    select 1
    from jsonb_array_elements(v_jwt->'amr') as entry
    where jsonb_typeof(entry) = 'object'
      and entry->>'method' = 'totp'
      and jsonb_typeof(entry->'timestamp') = 'number'
      and (entry->>'timestamp')::numeric is not null
      and (v_now_epoch - (entry->>'timestamp')::numeric) >= -15
      and (v_now_epoch - (entry->>'timestamp')::numeric) <= 120
  ) into v_has_fresh_totp;

  if not v_has_fresh_totp then
    raise exception 'Fresh TOTP authentication within the last 2 minutes is required.'
      using errcode = '42501';
  end if;

  select
    profile.id,
    profile.slug,
    profile.display_name,
    profile.visibility,
    profile.publication_state
  into
    v_profile_id,
    v_profile_slug,
    v_display_name,
    v_visibility,
    v_publication_state
  from public.profiles as profile
  where profile.slug = 'herobrinesiva'
  limit 1;

  if found then
    if nullif(btrim(v_display_name), '') is null then
      raise exception 'The canonical profile display name is invalid.'
        using errcode = '23514';
    end if;
    if v_visibility <> 'public'
       or v_publication_state <> 'published' then
      raise exception 'The existing profile is not public and published.'
        using errcode = '23514';
    end if;
  else
    insert into public.profiles (
      slug,
      display_name,
      biography,
      visibility,
      publication_state,
      sort_order
    )
    values (
      'herobrinesiva',
      'HerobrineSiva',
      null,
      'public',
      'published',
      0
    )
    on conflict (slug) do nothing
    returning id into v_profile_id;

    if v_profile_id is null then
      select
        profile.id,
        profile.slug,
        profile.display_name,
        profile.visibility,
        profile.publication_state
      into
        v_profile_id,
        v_profile_slug,
        v_display_name,
        v_visibility,
        v_publication_state
      from public.profiles as profile
      where profile.slug = 'herobrinesiva';

      if not found
         or nullif(btrim(v_display_name), '') is null
         or v_visibility <> 'public'
         or v_publication_state <> 'published' then
        raise exception 'The canonical profile slug is already in use.'
          using errcode = '23505';
      end if;
    end if;
  end if;

  select profile_owner.profile_id
  into v_owner_profile_id
  from public.profile_owners as profile_owner
  where profile_owner.user_id = v_user_id;

  if found then
    if v_owner_profile_id <> v_profile_id then
      raise exception 'The authenticated owner is already associated with another profile.'
        using errcode = '23505';
    end if;
    return v_profile_id;
  end if;

  select profile_owner.user_id
  into v_profile_owner_id
  from public.profile_owners as profile_owner
  where profile_owner.profile_id = v_profile_id;

  if found and v_profile_owner_id <> v_user_id then
    raise exception 'The canonical profile is already associated with another owner.'
      using errcode = '23505';
  end if;

  insert into public.profile_owners (profile_id, user_id)
  values (v_profile_id, v_user_id)
  on conflict do nothing;

  select profile_owner.profile_id
  into v_owner_profile_id
  from public.profile_owners as profile_owner
  where profile_owner.user_id = v_user_id;

  if not found or v_owner_profile_id <> v_profile_id then
    raise exception 'The owner profile association could not be established.'
      using errcode = '23505';
  end if;

  return v_profile_id;
end;
$function$;

commit;
