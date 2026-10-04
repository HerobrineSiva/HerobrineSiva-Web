begin;

create schema if not exists private;
revoke all on schema private from public;

create type public.user_role as enum ('owner', 'admin', 'visitor');
create type public.record_visibility as enum ('private', 'unlisted', 'public');
create type public.publication_state as enum ('draft', 'published', 'archived');
create type public.verification_state as enum ('draft', 'pending_verification', 'verified');
create type public.media_state as enum ('pending', 'ready', 'quarantined');

create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.user_role not null default 'visitor',
  disabled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  display_name text not null,
  biography text,
  visibility public.record_visibility not null default 'private',
  publication_state public.publication_state not null default 'draft',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profile_owners (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  user_id uuid not null unique references public.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.achievements (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  short_description text not null,
  full_description text not null,
  category text not null,
  occurred_on date,
  importance text not null,
  rarity text not null,
  verification public.verification_state not null default 'draft',
  visibility public.record_visibility not null default 'private',
  publication_state public.publication_state not null default 'draft',
  featured boolean not null default false,
  sort_order integer not null default 0,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  issuer text not null,
  description text not null,
  issued_on date,
  verification public.verification_state not null default 'draft',
  visibility public.record_visibility not null default 'private',
  publication_state public.publication_state not null default 'draft',
  featured boolean not null default false,
  sort_order integer not null default 0,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.certificate_private_metadata (
  certificate_id uuid primary key references public.certificates(id) on delete cascade,
  credential_reference text,
  private_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  summary text not null,
  overview text not null,
  status text not null check (status in ('in_progress', 'complete', 'on_hold')),
  year integer check (year is null or year between 1900 and 9999),
  source_url text,
  demo_url text,
  visibility public.record_visibility not null default 'private',
  publication_state public.publication_state not null default 'draft',
  featured boolean not null default false,
  sort_order integer not null default 0,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.project_case_studies (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null unique references public.projects(id) on delete cascade,
  challenge text,
  approach text,
  outcome text,
  lessons_learned text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.project_categories (
  project_id uuid not null references public.projects(id) on delete cascade,
  category text not null check (category in ('web', 'learning', 'other')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (project_id, category)
);

create table public.project_technologies (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  label text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (project_id, label)
);

create table public.skills (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  short_description text not null,
  full_description text not null,
  category text not null,
  level text not null check (level in ('exploring', 'learning', 'practicing', 'proficient', 'advanced')),
  importance text not null check (importance in ('supporting', 'notable', 'core')),
  verification public.verification_state not null default 'draft',
  visibility public.record_visibility not null default 'private',
  publication_state public.publication_state not null default 'draft',
  featured boolean not null default false,
  sort_order integer not null default 0,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.skill_relationships (
  skill_id uuid not null references public.skills(id) on delete cascade,
  related_skill_id uuid not null references public.skills(id) on delete cascade,
  relationship_type text not null,
  created_at timestamptz not null default now(),
  primary key (skill_id, related_skill_id, relationship_type),
  check (skill_id <> related_skill_id)
);

create table public.missions (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  description text not null,
  status text not null default 'planned' check (status in ('planned', 'active', 'complete', 'paused')),
  visibility public.record_visibility not null default 'private',
  publication_state public.publication_state not null default 'draft',
  sort_order integer not null default 0,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.learning_entries (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  body text not null,
  entry_date date not null default current_date,
  sort_order integer not null default 0,
  visibility public.record_visibility not null default 'private',
  publication_state public.publication_state not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.knowledge_notes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  body text not null,
  visibility public.record_visibility not null default 'private',
  publication_state public.publication_state not null default 'draft',
  sort_order integer not null default 0,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.timeline_events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  summary text,
  occurred_at timestamptz not null,
  achievement_id uuid references public.achievements(id) on delete cascade,
  certificate_id uuid references public.certificates(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  mission_id uuid references public.missions(id) on delete cascade,
  learning_entry_id uuid references public.learning_entries(id) on delete cascade,
  visibility public.record_visibility not null default 'private',
  publication_state public.publication_state not null default 'draft',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(achievement_id, certificate_id, project_id, mission_id, learning_entry_id) = 1)
);

create table public.media (
  id uuid primary key default gen_random_uuid(),
  storage_bucket text not null default 'archive-private',
  storage_path text not null,
  original_filename text not null check (length(original_filename) between 1 and 255),
  media_type text not null,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  byte_size bigint not null check (byte_size between 1 and 10485760),
  alt_text text,
  state public.media_state not null default 'pending',
  visibility public.record_visibility not null default 'private',
  uploaded_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (storage_bucket, storage_path)
);

create table public.achievement_media (
  achievement_id uuid not null references public.achievements(id) on delete cascade,
  media_id uuid not null references public.media(id) on delete cascade,
  purpose text not null default 'evidence',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (achievement_id, media_id)
);

create table public.certificate_media (
  certificate_id uuid not null references public.certificates(id) on delete cascade,
  media_id uuid not null references public.media(id) on delete cascade,
  purpose text not null default 'evidence',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (certificate_id, media_id)
);

create table public.project_media (
  project_id uuid not null references public.projects(id) on delete cascade,
  media_id uuid not null references public.media(id) on delete cascade,
  purpose text not null default 'cover',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (project_id, media_id)
);

create table public.resume_branches (
  id uuid primary key default gen_random_uuid(),
  slug text not null,
  title text not null,
  description text,
  visibility public.record_visibility not null default 'private',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (slug)
);

create table public.resume_branch_owners (
  branch_id uuid primary key references public.resume_branches(id) on delete cascade,
  owner_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.resume_versions (
  id uuid primary key default gen_random_uuid(),
  branch_id uuid not null references public.resume_branches(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  title text not null,
  visibility public.record_visibility not null default 'private',
  publication_state public.publication_state not null default 'draft',
  is_current boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (branch_id, version_number)
);

create unique index resume_versions_one_current_per_branch
  on public.resume_versions(branch_id) where is_current;

create table public.resume_sections (
  id uuid primary key default gen_random_uuid(),
  resume_version_id uuid not null references public.resume_versions(id) on delete cascade,
  section_key text not null,
  title text not null,
  body text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (resume_version_id, section_key)
);

create table public.identity_links (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  label text not null,
  platform text not null,
  url text not null,
  visibility public.record_visibility not null default 'private',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.testimonials (
  id uuid primary key default gen_random_uuid(),
  author_name text not null,
  author_context text,
  body text not null,
  visibility public.record_visibility not null default 'private',
  publication_state public.publication_state not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.testimonial_private_metadata (
  testimonial_id uuid primary key references public.testimonials(id) on delete cascade,
  consent_recorded_at timestamptz,
  moderation_state text not null default 'pending' check (moderation_state in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references public.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.guestbook_entries (
  id uuid primary key default gen_random_uuid(),
  author_name text not null,
  message text not null,
  visibility public.record_visibility not null default 'private',
  publication_state public.publication_state not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.guestbook_private_metadata (
  guestbook_entry_id uuid primary key references public.guestbook_entries(id) on delete cascade,
  moderation_state text not null default 'pending' check (moderation_state in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references public.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.activity_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.users(id) on delete set null,
  action text not null,
  subject_type text not null,
  subject_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.site_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  label text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.achievement_tags (
  achievement_id uuid not null references public.achievements(id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (achievement_id, tag_id)
);

create table public.project_tags (
  project_id uuid not null references public.projects(id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (project_id, tag_id)
);

create table public.knowledge_tags (
  knowledge_note_id uuid not null references public.knowledge_notes(id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (knowledge_note_id, tag_id)
);

create table public.achievement_skills (
  achievement_id uuid not null references public.achievements(id) on delete cascade,
  skill_id uuid not null references public.skills(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (achievement_id, skill_id)
);

create table public.achievement_projects (
  achievement_id uuid not null references public.achievements(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (achievement_id, project_id)
);

create table public.certificate_achievements (
  certificate_id uuid not null references public.certificates(id) on delete cascade,
  achievement_id uuid not null references public.achievements(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (certificate_id, achievement_id)
);

create table public.achievement_missions (
  achievement_id uuid not null references public.achievements(id) on delete cascade,
  mission_id uuid not null references public.missions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (achievement_id, mission_id)
);

create table public.project_skills (
  project_id uuid not null references public.projects(id) on delete cascade,
  skill_id uuid not null references public.skills(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (project_id, skill_id)
);

create table public.certificate_skills (
  certificate_id uuid not null references public.certificates(id) on delete cascade,
  skill_id uuid not null references public.skills(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (certificate_id, skill_id)
);

create table public.certificate_projects (
  certificate_id uuid not null references public.certificates(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (certificate_id, project_id)
);

create table public.skill_missions (
  skill_id uuid not null references public.skills(id) on delete cascade,
  mission_id uuid not null references public.missions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (skill_id, mission_id)
);

create table public.skill_learning_entries (
  skill_id uuid not null references public.skills(id) on delete cascade,
  learning_entry_id uuid not null references public.learning_entries(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (skill_id, learning_entry_id)
);

create table public.project_missions (
  project_id uuid not null references public.projects(id) on delete cascade,
  mission_id uuid not null references public.missions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (project_id, mission_id)
);

create table public.skill_knowledge_notes (
  skill_id uuid not null references public.skills(id) on delete cascade,
  knowledge_note_id uuid not null references public.knowledge_notes(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (skill_id, knowledge_note_id)
);

create table public.skill_resume_versions (
  skill_id uuid not null references public.skills(id) on delete cascade,
  resume_version_id uuid not null references public.resume_versions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (skill_id, resume_version_id)
);

create table public.project_resume_versions (
  project_id uuid not null references public.projects(id) on delete cascade,
  resume_version_id uuid not null references public.resume_versions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (project_id, resume_version_id)
);

create table public.achievement_resume_versions (
  achievement_id uuid not null references public.achievements(id) on delete cascade,
  resume_version_id uuid not null references public.resume_versions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (achievement_id, resume_version_id)
);

create index achievements_public_order_idx
  on public.achievements(sort_order, occurred_on desc)
  where visibility = 'public' and publication_state = 'published' and verification = 'verified';
create index certificates_public_order_idx
  on public.certificates(sort_order, issued_on desc)
  where visibility = 'public' and publication_state = 'published' and verification = 'verified';
create index projects_public_order_idx
  on public.projects(sort_order, created_at desc)
  where visibility = 'public' and publication_state = 'published';
create index skills_public_order_idx
  on public.skills(sort_order, title)
  where visibility = 'public' and publication_state = 'published' and verification = 'verified';
create index missions_public_order_idx
  on public.missions(sort_order, created_at desc)
  where visibility = 'public' and publication_state = 'published';
create index knowledge_notes_public_order_idx
  on public.knowledge_notes(sort_order, title)
  where visibility = 'public' and publication_state = 'published';
create index media_uploaded_by_idx on public.media(uploaded_by);
create index activity_log_created_at_idx on public.activity_log(created_at desc);
create index guestbook_publication_created_idx on public.guestbook_entries(publication_state, created_at desc);
create index learning_entries_date_idx on public.learning_entries(entry_date desc);
create index profile_owners_user_idx on public.profile_owners(user_id);
create index resume_branch_owners_owner_idx on public.resume_branch_owners(owner_id);
create index project_categories_category_idx on public.project_categories(category, project_id);
create index project_technologies_project_order_idx on public.project_technologies(project_id, sort_order);
create index skill_relationships_related_idx on public.skill_relationships(related_skill_id, skill_id);
create index achievement_tags_tag_idx on public.achievement_tags(tag_id, achievement_id);
create index project_tags_tag_idx on public.project_tags(tag_id, project_id);
create index knowledge_tags_tag_idx on public.knowledge_tags(tag_id, knowledge_note_id);
create index achievement_skills_skill_idx on public.achievement_skills(skill_id, achievement_id);
create index achievement_projects_project_idx on public.achievement_projects(project_id, achievement_id);
create index certificate_achievements_achievement_idx on public.certificate_achievements(achievement_id, certificate_id);
create index certificate_skills_skill_idx on public.certificate_skills(skill_id, certificate_id);
create index certificate_projects_project_idx on public.certificate_projects(project_id, certificate_id);
create index achievement_missions_mission_idx on public.achievement_missions(mission_id, achievement_id);
create index project_skills_skill_idx on public.project_skills(skill_id, project_id);
create index project_missions_mission_idx on public.project_missions(mission_id, project_id);
create index skill_missions_mission_idx on public.skill_missions(mission_id, skill_id);
create index skill_learning_entries_entry_idx on public.skill_learning_entries(learning_entry_id, skill_id);
create index skill_knowledge_notes_note_idx on public.skill_knowledge_notes(knowledge_note_id, skill_id);
create index skill_resume_versions_version_idx on public.skill_resume_versions(resume_version_id, skill_id);
create index project_resume_versions_version_idx on public.project_resume_versions(resume_version_id, project_id);
create index achievement_resume_versions_version_idx on public.achievement_resume_versions(resume_version_id, achievement_id);
create index achievement_media_media_idx on public.achievement_media(media_id, achievement_id);
create index certificate_media_media_idx on public.certificate_media(media_id, certificate_id);
create index project_media_media_idx on public.project_media(media_id, project_id);

create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.users as app_user
    where app_user.id = (select auth.uid())
      and app_user.role in ('owner', 'admin')
      and app_user.disabled_at is null
  );
$$;

create function private.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.users as app_user
    where app_user.id = (select auth.uid())
      and app_user.role = 'owner'
      and app_user.disabled_at is null
  );
$$;

create function private.is_public_media(media_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.media as file
    where file.id = media_id
      and file.state = 'ready'
      and file.visibility = 'public'
  );
$$;

create function private.can_read_archive_media(bucket_name text, object_name text)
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
      )
  );
$$;

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function private.is_admin() from public;
revoke all on function private.is_owner() from public;
revoke all on function private.is_public_media(uuid) from public;
revoke all on function private.can_read_archive_media(text, text) from public;
revoke all on function private.set_updated_at() from public;
grant usage on schema private to anon, authenticated;
grant execute on function private.is_admin() to authenticated;
grant execute on function private.is_owner() to authenticated;
grant execute on function private.is_public_media(uuid) to anon, authenticated;
grant execute on function private.can_read_archive_media(text, text) to anon, authenticated;

do $$
declare
  table_name text;
  mutable_tables text[] := array[
    'users', 'profiles', 'achievements', 'certificates', 'projects',
    'project_case_studies', 'skills', 'missions', 'learning_entries',
    'knowledge_notes', 'timeline_events', 'media', 'resume_branches',
    'resume_versions', 'resume_sections', 'identity_links', 'testimonials',
    'guestbook_entries', 'site_settings', 'tags', 'certificate_private_metadata',
    'testimonial_private_metadata', 'guestbook_private_metadata'
  ];
  all_tables text[] := array[
    'users', 'profiles', 'profile_owners', 'achievements', 'certificates',
    'certificate_private_metadata', 'projects',
    'project_case_studies', 'project_categories', 'project_technologies',
    'skills', 'skill_relationships', 'missions',
    'learning_entries', 'knowledge_notes', 'timeline_events', 'media',
    'achievement_media', 'certificate_media', 'project_media',
    'resume_branches', 'resume_branch_owners', 'resume_versions', 'resume_sections', 'identity_links',
    'testimonials', 'testimonial_private_metadata', 'guestbook_entries',
    'guestbook_private_metadata', 'activity_log', 'site_settings', 'tags',
    'achievement_tags', 'project_tags',
    'knowledge_tags', 'achievement_skills',
    'achievement_projects', 'certificate_achievements', 'achievement_missions',
    'project_skills', 'project_missions', 'skill_knowledge_notes',
    'skill_resume_versions', 'project_resume_versions', 'achievement_resume_versions'
    , 'certificate_skills', 'certificate_projects', 'skill_missions',
    'skill_learning_entries'
  ];
begin
  foreach table_name in array mutable_tables loop
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function private.set_updated_at()',
      table_name
    );
  end loop;

  foreach table_name in array all_tables loop
    execute format('alter table public.%I enable row level security', table_name);
    if table_name = 'users' then
      execute 'create policy owner_manage_users on public.users for all to authenticated using (private.is_owner()) with check (private.is_owner())';
    else
      execute format(
        'create policy admin_manage_%I on public.%I for all to authenticated using (private.is_admin()) with check (private.is_admin())',
        table_name,
        table_name
      );
    end if;
    execute format('revoke all on table public.%I from anon, authenticated', table_name);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', table_name);
  end loop;
end;
$$;

grant select on public.achievements to anon, authenticated;
grant select (id, slug, display_name, biography, visibility, publication_state, sort_order, created_at, updated_at)
  on public.profiles to anon, authenticated;
grant select (id, slug, title, issuer, description, issued_on, verification, visibility, publication_state, featured, sort_order, published_at, created_at, updated_at)
  on public.certificates to anon, authenticated;
grant select on public.projects to anon, authenticated;
grant select on public.project_case_studies to anon, authenticated;
grant select on public.project_categories to anon, authenticated;
grant select on public.project_technologies to anon, authenticated;
grant select on public.skills to anon, authenticated;
grant select on public.missions to anon, authenticated;
grant select on public.learning_entries to anon, authenticated;
grant select on public.knowledge_notes to anon, authenticated;
grant select on public.timeline_events to anon, authenticated;
grant select (id, author_name, author_context, body, created_at)
  on public.testimonials to anon, authenticated;
grant select (id, author_name, message, created_at)
  on public.guestbook_entries to anon, authenticated;
grant select on public.tags to anon, authenticated;
grant select on public.achievement_media to anon, authenticated;
grant select on public.certificate_media to anon, authenticated;
grant select on public.project_media to anon, authenticated;
grant select on public.achievement_tags to anon, authenticated;
grant select on public.project_tags to anon, authenticated;
grant select on public.knowledge_tags to anon, authenticated;
grant select on public.skill_relationships to anon, authenticated;
grant select on public.achievement_skills to anon, authenticated;
grant select on public.achievement_projects to anon, authenticated;
grant select on public.certificate_achievements to anon, authenticated;
grant select on public.certificate_skills to anon, authenticated;
grant select on public.certificate_projects to anon, authenticated;
grant select on public.achievement_missions to anon, authenticated;
grant select on public.project_skills to anon, authenticated;
grant select on public.project_missions to anon, authenticated;
grant select on public.skill_knowledge_notes to anon, authenticated;
grant select on public.skill_missions to anon, authenticated;
grant select on public.skill_learning_entries to anon, authenticated;
grant select on public.skill_resume_versions to anon, authenticated;
grant select on public.project_resume_versions to anon, authenticated;
grant select on public.achievement_resume_versions to anon, authenticated;
grant select (id, slug, title, description, visibility, created_at, updated_at)
  on public.resume_branches to anon, authenticated;
grant select on public.resume_versions to anon, authenticated;
grant select on public.resume_sections to anon, authenticated;
grant select (id, profile_id, label, platform, url, sort_order, created_at, updated_at)
  on public.identity_links to anon, authenticated;

create policy public_profiles_read on public.profiles
  for select to anon, authenticated
  using (visibility = 'public' and publication_state = 'published');

create policy public_achievements_read on public.achievements
  for select to anon, authenticated
  using (visibility = 'public' and publication_state = 'published' and verification = 'verified');

create policy public_certificates_read on public.certificates
  for select to anon, authenticated
  using (visibility = 'public' and publication_state = 'published' and verification = 'verified');

create policy public_projects_read on public.projects
  for select to anon, authenticated
  using (visibility = 'public' and publication_state = 'published');

create policy public_project_case_studies_read on public.project_case_studies
  for select to anon, authenticated
  using (exists (
    select 1 from public.projects as project
    where project.id = project_case_studies.project_id
      and project.visibility = 'public'
      and project.publication_state = 'published'
  ));

create policy public_project_categories_read on public.project_categories
  for select to anon, authenticated
  using (exists (
    select 1 from public.projects as project
    where project.id = project_categories.project_id
      and project.visibility = 'public'
      and project.publication_state = 'published'
  ));

create policy public_project_technologies_read on public.project_technologies
  for select to anon, authenticated
  using (exists (
    select 1 from public.projects as project
    where project.id = project_technologies.project_id
      and project.visibility = 'public'
      and project.publication_state = 'published'
  ));

create policy public_skills_read on public.skills
  for select to anon, authenticated
  using (visibility = 'public' and publication_state = 'published' and verification = 'verified');

create policy public_missions_read on public.missions
  for select to anon, authenticated
  using (visibility = 'public' and publication_state = 'published');

create policy public_learning_entries_read on public.learning_entries
  for select to anon, authenticated
  using (visibility = 'public' and publication_state = 'published');

create policy public_knowledge_notes_read on public.knowledge_notes
  for select to anon, authenticated
  using (visibility = 'public' and publication_state = 'published');

create policy public_timeline_events_read on public.timeline_events
  for select to anon, authenticated
  using (
    visibility = 'public'
    and publication_state = 'published'
    and (
      exists (select 1 from public.achievements as record where record.id = timeline_events.achievement_id and record.visibility = 'public' and record.publication_state = 'published' and record.verification = 'verified')
      or exists (select 1 from public.certificates as record where record.id = timeline_events.certificate_id and record.visibility = 'public' and record.publication_state = 'published' and record.verification = 'verified')
      or exists (select 1 from public.projects as record where record.id = timeline_events.project_id and record.visibility = 'public' and record.publication_state = 'published')
      or exists (select 1 from public.missions as record where record.id = timeline_events.mission_id and record.visibility = 'public' and record.publication_state = 'published')
      or exists (select 1 from public.learning_entries as record where record.id = timeline_events.learning_entry_id and record.visibility = 'public' and record.publication_state = 'published')
    )
  );

create policy public_identity_links_read on public.identity_links
  for select to anon, authenticated
  using (
    visibility = 'public'
    and exists (
      select 1 from public.profiles as profile
      where profile.id = identity_links.profile_id
        and profile.visibility = 'public'
        and profile.publication_state = 'published'
    )
  );

create policy public_testimonials_read on public.testimonials
  for select to anon, authenticated
  using (publication_state = 'published' and visibility = 'public');

create policy public_guestbook_entries_read on public.guestbook_entries
  for select to anon, authenticated
  using (publication_state = 'published' and visibility = 'public');

create policy public_resume_branches_read on public.resume_branches
  for select to anon, authenticated
  using (visibility = 'public');

create policy public_resume_versions_read on public.resume_versions
  for select to anon, authenticated
  using (
    visibility = 'public'
    and publication_state = 'published'
    and exists (
      select 1 from public.resume_branches as branch
      where branch.id = resume_versions.branch_id and branch.visibility = 'public'
    )
  );

create policy public_resume_sections_read on public.resume_sections
  for select to anon, authenticated
  using (exists (
    select 1 from public.resume_versions as version
    where version.id = resume_sections.resume_version_id
      and version.visibility = 'public'
      and version.publication_state = 'published'
      and exists (
        select 1 from public.resume_branches as branch
        where branch.id = version.branch_id and branch.visibility = 'public'
      )
  ));

create policy public_skill_relationships_read on public.skill_relationships
  for select to anon, authenticated
  using (
    exists (select 1 from public.skills as skill where skill.id = skill_relationships.skill_id and skill.visibility = 'public' and skill.publication_state = 'published' and skill.verification = 'verified')
    and exists (select 1 from public.skills as related where related.id = skill_relationships.related_skill_id and related.visibility = 'public' and related.publication_state = 'published' and related.verification = 'verified')
  );

create policy public_achievement_skills_read on public.achievement_skills
  for select to anon, authenticated
  using (
    exists (select 1 from public.achievements as achievement where achievement.id = achievement_skills.achievement_id and achievement.visibility = 'public' and achievement.publication_state = 'published' and achievement.verification = 'verified')
    and exists (select 1 from public.skills as skill where skill.id = achievement_skills.skill_id and skill.visibility = 'public' and skill.publication_state = 'published' and skill.verification = 'verified')
  );

create policy public_achievement_projects_read on public.achievement_projects
  for select to anon, authenticated
  using (
    exists (select 1 from public.achievements as achievement where achievement.id = achievement_projects.achievement_id and achievement.visibility = 'public' and achievement.publication_state = 'published' and achievement.verification = 'verified')
    and exists (select 1 from public.projects as project where project.id = achievement_projects.project_id and project.visibility = 'public' and project.publication_state = 'published')
  );

create policy public_certificate_achievements_read on public.certificate_achievements
  for select to anon, authenticated
  using (
    exists (select 1 from public.certificates as certificate where certificate.id = certificate_achievements.certificate_id and certificate.visibility = 'public' and certificate.publication_state = 'published' and certificate.verification = 'verified')
    and exists (select 1 from public.achievements as achievement where achievement.id = certificate_achievements.achievement_id and achievement.visibility = 'public' and achievement.publication_state = 'published' and achievement.verification = 'verified')
  );

create policy public_certificate_skills_read on public.certificate_skills
  for select to anon, authenticated
  using (
    exists (select 1 from public.certificates as certificate where certificate.id = certificate_skills.certificate_id and certificate.visibility = 'public' and certificate.publication_state = 'published' and certificate.verification = 'verified')
    and exists (select 1 from public.skills as skill where skill.id = certificate_skills.skill_id and skill.visibility = 'public' and skill.publication_state = 'published' and skill.verification = 'verified')
  );

create policy public_certificate_projects_read on public.certificate_projects
  for select to anon, authenticated
  using (
    exists (select 1 from public.certificates as certificate where certificate.id = certificate_projects.certificate_id and certificate.visibility = 'public' and certificate.publication_state = 'published' and certificate.verification = 'verified')
    and exists (select 1 from public.projects as project where project.id = certificate_projects.project_id and project.visibility = 'public' and project.publication_state = 'published')
  );

create policy public_achievement_missions_read on public.achievement_missions
  for select to anon, authenticated
  using (
    exists (select 1 from public.achievements as achievement where achievement.id = achievement_missions.achievement_id and achievement.visibility = 'public' and achievement.publication_state = 'published' and achievement.verification = 'verified')
    and exists (select 1 from public.missions as mission where mission.id = achievement_missions.mission_id and mission.visibility = 'public' and mission.publication_state = 'published')
  );

create policy public_project_skills_read on public.project_skills
  for select to anon, authenticated
  using (
    exists (select 1 from public.projects as project where project.id = project_skills.project_id and project.visibility = 'public' and project.publication_state = 'published')
    and exists (select 1 from public.skills as skill where skill.id = project_skills.skill_id and skill.visibility = 'public' and skill.publication_state = 'published' and skill.verification = 'verified')
  );

create policy public_project_missions_read on public.project_missions
  for select to anon, authenticated
  using (
    exists (select 1 from public.projects as project where project.id = project_missions.project_id and project.visibility = 'public' and project.publication_state = 'published')
    and exists (select 1 from public.missions as mission where mission.id = project_missions.mission_id and mission.visibility = 'public' and mission.publication_state = 'published')
  );

create policy public_skill_knowledge_notes_read on public.skill_knowledge_notes
  for select to anon, authenticated
  using (
    exists (select 1 from public.skills as skill where skill.id = skill_knowledge_notes.skill_id and skill.visibility = 'public' and skill.publication_state = 'published' and skill.verification = 'verified')
    and exists (select 1 from public.knowledge_notes as note where note.id = skill_knowledge_notes.knowledge_note_id and note.visibility = 'public' and note.publication_state = 'published')
  );

create policy public_skill_missions_read on public.skill_missions
  for select to anon, authenticated
  using (
    exists (select 1 from public.skills as skill where skill.id = skill_missions.skill_id and skill.visibility = 'public' and skill.publication_state = 'published' and skill.verification = 'verified')
    and exists (select 1 from public.missions as mission where mission.id = skill_missions.mission_id and mission.visibility = 'public' and mission.publication_state = 'published')
  );

create policy public_skill_learning_entries_read on public.skill_learning_entries
  for select to anon, authenticated
  using (
    exists (select 1 from public.skills as skill where skill.id = skill_learning_entries.skill_id and skill.visibility = 'public' and skill.publication_state = 'published' and skill.verification = 'verified')
    and exists (select 1 from public.learning_entries as entry where entry.id = skill_learning_entries.learning_entry_id and entry.visibility = 'public' and entry.publication_state = 'published')
  );

create policy public_skill_resume_versions_read on public.skill_resume_versions
  for select to anon, authenticated
  using (
    exists (select 1 from public.skills as skill where skill.id = skill_resume_versions.skill_id and skill.visibility = 'public' and skill.publication_state = 'published' and skill.verification = 'verified')
    and exists (select 1 from public.resume_versions as version where version.id = skill_resume_versions.resume_version_id and version.visibility = 'public' and version.publication_state = 'published')
  );

create policy public_project_resume_versions_read on public.project_resume_versions
  for select to anon, authenticated
  using (
    exists (select 1 from public.projects as project where project.id = project_resume_versions.project_id and project.visibility = 'public' and project.publication_state = 'published')
    and exists (select 1 from public.resume_versions as version where version.id = project_resume_versions.resume_version_id and version.visibility = 'public' and version.publication_state = 'published')
  );

create policy public_achievement_resume_versions_read on public.achievement_resume_versions
  for select to anon, authenticated
  using (
    exists (select 1 from public.achievements as achievement where achievement.id = achievement_resume_versions.achievement_id and achievement.visibility = 'public' and achievement.publication_state = 'published' and achievement.verification = 'verified')
    and exists (select 1 from public.resume_versions as version where version.id = achievement_resume_versions.resume_version_id and version.visibility = 'public' and version.publication_state = 'published')
  );

create policy public_achievement_tags_read on public.achievement_tags
  for select to anon, authenticated
  using (exists (select 1 from public.achievements as achievement where achievement.id = achievement_tags.achievement_id and achievement.visibility = 'public' and achievement.publication_state = 'published' and achievement.verification = 'verified'));

create policy public_project_tags_read on public.project_tags
  for select to anon, authenticated
  using (exists (select 1 from public.projects as project where project.id = project_tags.project_id and project.visibility = 'public' and project.publication_state = 'published'));

create policy public_knowledge_tags_read on public.knowledge_tags
  for select to anon, authenticated
  using (exists (select 1 from public.knowledge_notes as note where note.id = knowledge_tags.knowledge_note_id and note.visibility = 'public' and note.publication_state = 'published'));

create policy public_tags_read on public.tags
  for select to anon, authenticated
  using (
    exists (select 1 from public.achievement_tags as relation join public.achievements as achievement on achievement.id = relation.achievement_id where relation.tag_id = tags.id and achievement.visibility = 'public' and achievement.publication_state = 'published' and achievement.verification = 'verified')
    or exists (select 1 from public.project_tags as relation join public.projects as project on project.id = relation.project_id where relation.tag_id = tags.id and project.visibility = 'public' and project.publication_state = 'published')
    or exists (select 1 from public.knowledge_tags as relation join public.knowledge_notes as note on note.id = relation.knowledge_note_id where relation.tag_id = tags.id and note.visibility = 'public' and note.publication_state = 'published')
  );

create policy public_project_media_read on public.project_media
  for select to anon, authenticated
  using (
    private.is_public_media(media_id)
    and exists (select 1 from public.projects as project where project.id = project_media.project_id and project.visibility = 'public' and project.publication_state = 'published')
  );

create policy public_achievement_media_read on public.achievement_media
  for select to anon, authenticated
  using (
    private.is_public_media(media_id)
    and exists (select 1 from public.achievements as achievement where achievement.id = achievement_media.achievement_id and achievement.visibility = 'public' and achievement.publication_state = 'published' and achievement.verification = 'verified')
  );

create policy public_certificate_media_read on public.certificate_media
  for select to anon, authenticated
  using (
    private.is_public_media(media_id)
    and exists (select 1 from public.certificates as certificate where certificate.id = certificate_media.certificate_id and certificate.visibility = 'public' and certificate.publication_state = 'published' and certificate.verification = 'verified')
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'archive-private',
  'archive-private',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy public_published_archive_media_read on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'archive-private'
    and private.can_read_archive_media(bucket_id, name)
  );

create policy admin_manage_archive_private_objects on storage.objects
  for all to authenticated
  using (bucket_id = 'archive-private' and private.is_admin())
  with check (bucket_id = 'archive-private' and private.is_admin());

commit;