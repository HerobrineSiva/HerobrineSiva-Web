-- Certificate document roles are intentionally separate from the legacy purpose
-- column so existing relationships and their historical meaning are preserved.
alter table public.certificate_media
  add column if not exists media_role text not null default 'evidence';

alter table public.certificate_media
  add constraint certificate_media_role_check
  check (media_role in ('primary', 'evidence')) not valid;

alter table public.certificate_media
  validate constraint certificate_media_role_check;

-- A sole legacy link is unambiguous; multiple links remain evidence until an
-- administrator deliberately selects the primary document.
update public.certificate_media as link
set media_role = 'primary'
where link.media_role = 'evidence'
  and (select count(*) from public.certificate_media as sibling where sibling.certificate_id = link.certificate_id) = 1;

create unique index if not exists certificate_media_one_primary_per_certificate
  on public.certificate_media (certificate_id)
  where media_role = 'primary';

-- Returns no row unless both the certificate and its primary media satisfy
-- every public archive eligibility condition. It deliberately does not return
-- credential references, private notes, or any unrelated media metadata.
create or replace function public.get_public_certificate_primary_media(requested_certificate_id uuid)
returns table (media_id uuid, storage_path text, original_filename text, mime_type text, alt_text text)
language sql stable security definer set search_path = ''
as $$
  select file.id, file.storage_path, file.original_filename, file.mime_type, file.alt_text
  from public.certificates as certificate
  join public.certificate_media as relation on relation.certificate_id = certificate.id and relation.media_role = 'primary'
  join public.media as file on file.id = relation.media_id
  where certificate.id = requested_certificate_id
    and certificate.visibility = 'public' and certificate.publication_state = 'published' and certificate.verification = 'verified'
    and file.state = 'ready' and file.visibility = 'public';
$$;

revoke all on function public.get_public_certificate_primary_media(uuid) from public;
grant execute on function public.get_public_certificate_primary_media(uuid) to anon, authenticated;

create or replace function public.get_public_certificate_evidence(requested_certificate_id uuid)
returns table (media_id uuid, storage_path text, original_filename text, mime_type text, alt_text text)
language sql stable security definer set search_path = ''
as $$
  select file.id, file.storage_path, file.original_filename, file.mime_type, file.alt_text
  from public.certificates as certificate
  join public.certificate_media as relation on relation.certificate_id = certificate.id and relation.media_role = 'evidence'
  join public.media as file on file.id = relation.media_id
  where certificate.id = requested_certificate_id
    and certificate.visibility = 'public' and certificate.publication_state = 'published' and certificate.verification = 'verified'
    and file.state = 'ready' and file.visibility = 'public'
  order by relation.sort_order, relation.created_at, relation.media_id;
$$;
revoke all on function public.get_public_certificate_evidence(uuid) from public;
grant execute on function public.get_public_certificate_evidence(uuid) to anon, authenticated;
