begin;

create policy public_project_media_metadata_read
  on public.media
  for select to anon
  using (
    storage_bucket = 'archive-private'
    and media_type = 'image'
    and mime_type in ('image/jpeg', 'image/png', 'image/webp')
    and state = 'ready'
    and visibility = 'public'
    and exists (
      select 1
      from public.project_media as relation
      join public.projects as project on project.id = relation.project_id
      where relation.media_id = media.id
        and project.visibility = 'public'
        and project.publication_state = 'published'
    )
  );

grant select (
  id,
  storage_bucket,
  storage_path,
  alt_text,
  media_type,
  state,
  visibility
) on public.media to anon;

commit;
