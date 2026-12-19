import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDefaultProfileStudioConfig } from "@/features/identity/config";

const collaborators = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  getAdminSupabaseClient: vi.fn(),
  createAdminSignedUrl: vi.fn(),
}));

vi.mock("@/features/auth/server/access", () => ({
  requireAdmin: collaborators.requireAdmin,
}));
vi.mock("@/services/database/server", () => ({
  getAdminSupabaseClient: collaborators.getAdminSupabaseClient,
}));
vi.mock("@/services/storage/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/storage/server")>();
  return { ...actual, createAdminSignedUrl: collaborators.createAdminSignedUrl };
});

import { getIdentityStudioData } from "@/features/identity/server/admin-repository";

const profileId = "b2222222-2222-4222-8222-222222222222";

function makeQuery(result: { data: unknown; error: null }) {
  const query: Record<string, unknown> = {};
  query.select = vi.fn(() => query);
  query.eq = vi.fn(() => query);
  query.order = vi.fn(() => query);
  query.maybeSingle = vi.fn(() => Promise.resolve(result));
  query.then = (
    onFulfilled: (value: typeof result) => unknown,
    onRejected?: (reason: unknown) => unknown,
  ) => Promise.resolve(result).then(onFulfilled, onRejected);
  return query;
}

beforeEach(() => {
  collaborators.requireAdmin.mockReset().mockResolvedValue({
    subject: "owner-user-1",
    role: "owner",
    expiresAt: "",
  });
  collaborators.createAdminSignedUrl.mockReset();
});

describe("Identity Studio admin repository", () => {
  it("reloads the persisted draft and published section visibility independently", async () => {
    const draftConfig = createDefaultProfileStudioConfig();
    draftConfig.identity.displayName = "Saved draft";
    draftConfig.layout.desktop.sections.find(
      (section) => section.id === "socials",
    )!.visible = false;
    const publishedConfig = createDefaultProfileStudioConfig();
    publishedConfig.identity.displayName = "Published identity";
    const results: Record<string, { data: unknown; error: null }> = {
      profile_owners: { data: { profile_id: profileId }, error: null },
      profiles: {
        data: {
          id: profileId,
          slug: "herobrinesiva",
          display_name: "Published identity",
          biography: "Published biography",
        },
        error: null,
      },
      profile_studio_configs: {
        data: {
          profile_id: profileId,
          draft_config: draftConfig,
          published_config: publishedConfig,
          draft_avatar_media_id: null,
          published_avatar_media_id: null,
          draft_version: 4,
          published_version: 3,
          published_at: "2026-12-05T12:00:00Z",
        },
        error: null,
      },
      identity_links: { data: [], error: null },
    };
    const client = {
      from: vi.fn((table: string) => makeQuery(results[table]!)),
    };
    collaborators.getAdminSupabaseClient.mockResolvedValue({
      status: "available",
      client,
    });

    const result = await getIdentityStudioData();

    expect(result).toMatchObject({
      status: "ready",
      draftVersion: 4,
      publishedVersion: 3,
      draftConfig: {
        identity: { displayName: "Saved draft" },
        layout: {
          desktop: {
            sections: expect.arrayContaining([
              expect.objectContaining({ id: "socials", visible: false }),
            ]),
          },
        },
      },
      publishedConfig: {
        identity: { displayName: "Published identity" },
        layout: {
          desktop: {
            sections: expect.arrayContaining([
              expect.objectContaining({ id: "socials", visible: true }),
            ]),
          },
        },
      },
    });
  });
});
