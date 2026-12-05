begin;

-- 1. Enforce at most one active owner across the entire database.
-- Validates any pre-existing relation or index with the same name before creating.
do $$
declare
  v_class_oid oid;
  v_relkind "char";
  v_indrelid oid;
  v_is_unique boolean;
  v_is_valid boolean;
  v_is_ready boolean;
  v_key_count smallint;
  v_attname name;
  v_pred text;
  v_pred_valid boolean;
begin
  select c.oid, c.relkind into v_class_oid, v_relkind
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relname = 'users_single_active_owner_idx';

  if found then
    -- Must be an index (relkind = 'i')
    if v_relkind <> 'i' then
      raise exception 'Relation public.users_single_active_owner_idx exists but is not an index (relkind = %).', v_relkind
        using errcode = '42809';
    end if;

    select
      i.indrelid,
      i.indisunique,
      i.indisvalid,
      i.indisready,
      i.indnatts,
      (select a.attname from pg_attribute a where a.attrelid = i.indrelid and a.attnum = i.indkey[0]),
      pg_get_expr(i.indpred, i.indrelid)
    into
      v_indrelid,
      v_is_unique,
      v_is_valid,
      v_is_ready,
      v_key_count,
      v_attname,
      v_pred
    from pg_index i
    where i.indexrelid = v_class_oid;

    if not found
       or v_indrelid is null
       or v_is_unique is null
       or v_is_valid is null
       or v_is_ready is null
       or v_key_count is null
       or v_attname is null
       or v_pred is null
    then
      raise exception 'Existing relation public.users_single_active_owner_idx has incomplete, invalid, or non-partial catalog metadata.'
        using errcode = '42809';
    end if;

    if v_indrelid <> 'public.users'::regclass then
      raise exception 'Index public.users_single_active_owner_idx belongs to table % instead of public.users.',
        v_indrelid::regclass
        using errcode = '42809';
    end if;

    if v_is_unique is distinct from true
       or v_is_valid is distinct from true
       or v_is_ready is distinct from true
       or v_key_count <> 1
       or v_attname <> 'role'
    then
      raise exception 'Existing index public.users_single_active_owner_idx definition is incompatible or invalid.'
        using errcode = '42809';
    end if;

    v_pred_valid := v_pred ~* '^\s*\(+\s*role\s*=\s*''owner''(:+(public\.)?user_role)?\s*\)+\s+AND\s+\(+\s*disabled_at\s+IS\s+NULL\s*\)+\s*$'
                 or v_pred ~* '^\s*\(+\s*disabled_at\s+IS\s+NULL\s*\)+\s+AND\s+\(+\s*role\s*=\s*''owner''(:+(public\.)?user_role)?\s*\)+\s*$';

    if v_pred_valid is distinct from true then
      raise exception 'Existing index public.users_single_active_owner_idx has an unexpected predicate: %', v_pred
        using errcode = '42809';
    end if;
  else
    create unique index users_single_active_owner_idx
      on public.users (role)
      where role = 'owner' and disabled_at is null;
  end if;
end $$;

-- 2. Define the secure initializer function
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
  v_profile_count bigint;
begin
  -- Check 1: Must be authenticated
  if v_user_id is null then
    raise exception 'An active authenticated owner is required.'
      using errcode = '42501';
  end if;

  -- Check 2: Must satisfy private.is_admin()
  if not private.is_admin() then
    raise exception 'An active authenticated owner is required.'
      using errcode = '42501';
  end if;

  -- Check 3 & Concurrency Protection:
  -- 1. Initial count of active owners
  select count(*)
  into v_owner_count
  from public.users as app_user
  where app_user.role = 'owner'
    and app_user.disabled_at is null;

  if v_owner_count <> 1 then
    raise exception 'Exactly one active owner is required to initialize the profile.'
      using errcode = '42501';
  end if;

  -- 2. Lock the active owner row FOR UPDATE to protect against concurrent ownership changes
  select app_user.id
  into v_canonical_owner_id
  from public.users as app_user
  where app_user.role = 'owner'
    and app_user.disabled_at is null
  for update;

  -- 3. Re-check active owner count after acquiring the lock (fails closed if an owner was concurrently added/modified)
  select count(*)
  into v_owner_count
  from public.users as app_user
  where app_user.role = 'owner'
    and app_user.disabled_at is null;

  if v_owner_count <> 1 then
    raise exception 'Exactly one active owner is required to initialize the profile.'
      using errcode = '42501';
  end if;

  -- Check 4: Caller must be that single active owner
  if v_canonical_owner_id is null or v_canonical_owner_id <> v_user_id then
    raise exception 'Only the designated active owner can initialize this profile.'
      using errcode = '42501';
  end if;

  -- Check 5: Defensive in-database fresh TOTP validation using auth.jwt()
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

  -- Defensively extract TOTP timestamp and verify freshness (120s window, 15s future skew)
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

  -- Check 6: Verify no conflicting canonical profile records exist
  select count(*)
  into v_profile_count
  from public.profiles as profile
  where profile.slug = 'herobrinesiva'
     or profile.display_name = 'HerobrineSiva';

  if v_profile_count > 1 then
    raise exception 'Multiple profile records match the canonical identity.'
      using errcode = '23505';
  end if;

  -- Find existing canonical profile if present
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
     or profile.display_name = 'HerobrineSiva'
  limit 1;

  if found then
    if v_profile_slug <> 'herobrinesiva'
       or v_display_name <> 'HerobrineSiva' then
      raise exception 'A matching identity exists with a different canonical slug.'
        using errcode = '23505';
    end if;
    if v_visibility <> 'public'
       or v_publication_state <> 'published' then
      raise exception 'The existing profile is not public and published.'
        using errcode = '23514';
    end if;
  else
    -- Idempotently create the canonical profile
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
         or v_display_name <> 'HerobrineSiva'
         or v_visibility <> 'public'
         or v_publication_state <> 'published' then
        raise exception 'The canonical profile slug is already in use.'
          using errcode = '23505';
      end if;
    end if;
  end if;

  -- Check if caller already has an associated profile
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

  -- Check if canonical profile is already owned by someone else
  select profile_owner.user_id
  into v_profile_owner_id
  from public.profile_owners as profile_owner
  where profile_owner.profile_id = v_profile_id;

  if found and v_profile_owner_id <> v_user_id then
    raise exception 'The canonical profile is already associated with another owner.'
      using errcode = '23505';
  end if;

  -- Establish the association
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

revoke all on function public.initialize_owner_profile() from public, anon;
grant execute on function public.initialize_owner_profile() to authenticated;

commit;
