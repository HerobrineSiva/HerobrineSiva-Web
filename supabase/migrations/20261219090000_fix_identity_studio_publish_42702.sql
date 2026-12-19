begin;

-- Fix PostgreSQL 42702 in publish_profile_studio.
-- profile_id is also a RETURNS TABLE output variable, so the target table
-- column must be qualified in the final UPDATE.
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

  update public.profiles as profile
  set
    display_name = v_display_name,
    biography = v_biography
  where profile.id = v_profile_id;

  v_new_draft_version := v_current_draft_version + 1;
  v_new_published_version := v_current_published_version + 1;

  update public.profile_studio_configs as studio
  set
    published_config = v_draft_config,
    published_avatar_media_id = v_draft_avatar_id,
    draft_version = v_new_draft_version,
    published_version = v_new_published_version,
    published_at = v_published_at
  where studio.profile_id = v_profile_id;

  return query
    select v_profile_id, v_new_draft_version, v_new_published_version, v_published_at;
end;
$function$;

revoke all on function public.publish_profile_studio(integer) from public, anon;
grant execute on function public.publish_profile_studio(integer) to authenticated;

commit;
