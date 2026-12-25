import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  resolve(
    process.cwd(),
    "supabase/migrations/20261219090000_fix_identity_studio_publish_42702.sql",
  ),
  "utf8",
);

describe("Identity Studio publishing SQL migration", () => {
  it("qualifies the profile_studio_configs profile_id column", () => {
    expect(migration).toContain("update public.profile_studio_configs as studio");
    expect(migration).toContain("where studio.profile_id = v_profile_id;");
    expect(migration).not.toMatch(/where\s+profile_id\s*=\s*v_profile_id\s*;/i);
  });

  it("preserves owner, MFA, TOTP, ownership, and concurrency gates", () => {
    expect(migration).toContain("private.is_admin()");
    expect(migration).toContain("app_user.role = 'owner'");
    expect(migration).toContain("v_aal is distinct from 'aal2'");
    expect(migration).toContain("entry->>'method' = 'totp'");
    expect(migration).toContain("Fresh TOTP authentication within the last 2 minutes is required.");
    expect(migration).toContain("owner.user_id = v_user_id");
    expect(migration).toContain("v_owner_profile_id <> v_profile_id");
    expect(migration).toContain("v_current_draft_version <> p_expected_draft_version");
  });

  it("preserves avatar readiness and public/private visibility transitions", () => {
    expect(migration).toContain("v_media_type <> 'image' or v_media_state <> 'ready'");
    expect(migration).toContain("set visibility = 'public'");
    expect(migration).toContain("set visibility = 'private'");
  });

  it("retains invoker security and authenticated-only execution", () => {
    expect(migration).toContain("security invoker");
    expect(migration).toContain(
      "revoke all on function public.publish_profile_studio(integer) from public, anon;",
    );
    expect(migration).toContain(
      "grant execute on function public.publish_profile_studio(integer) to authenticated;",
    );
  });
});
