import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  new URL(
    "../../supabase/migrations/20261206100500_public_project_media_read.sql",
    import.meta.url,
  ),
  "utf8",
)
  .replace(/\s+/g, " ")
  .toLowerCase();

const initialSchema = readFileSync(
  new URL(
    "../../supabase/migrations/20261004000000_initial_schema.sql",
    import.meta.url,
  ),
  "utf8",
)
  .replace(/\s+/g, " ")
  .toLowerCase();

describe("Public project media access migration", () => {
  it("limits anonymous media reads to ready public images in the archive bucket", () => {
    expect(migration).toContain(
      "create policy public_project_media_metadata_read on public.media for select to anon using (",
    );
    expect(migration).toContain("storage_bucket = 'archive-private'");
    expect(migration).toContain("media_type = 'image'");
    expect(migration).toContain(
      "mime_type in ('image/jpeg', 'image/png', 'image/webp')",
    );
    expect(migration).toContain("state = 'ready'");
    expect(migration).toContain("visibility = 'public'");
  });

  it("excludes media not attached to public published projects", () => {
    expect(migration).toContain(
      "from public.project_media as relation join public.projects as project on project.id = relation.project_id",
    );
    expect(migration).toContain("where relation.media_id = media.id");
    expect(migration).toContain("project.visibility = 'public'");
    expect(migration).toContain(
      "project.publication_state = 'published'",
    );
  });

  it("grants anon only the metadata columns needed by the public repository", () => {
    expect(migration).toContain(
      "grant select ( id, storage_bucket, storage_path, alt_text, media_type, state, visibility ) on public.media to anon;",
    );
    expect(migration).not.toContain("grant select on public.media to anon");
  });

  it("adds anonymous access without replacing administrator RLS access", () => {
    expect(initialSchema).toContain(
      "create policy admin_manage_%i on public.%i for all to authenticated using (private.is_admin())",
    );
    expect(migration).not.toContain("drop policy");
    expect(migration).not.toContain("authenticated");
    expect(migration).not.toContain("disable row level security");
  });
});
