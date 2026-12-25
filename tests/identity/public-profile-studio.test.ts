import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDefaultProfileStudioConfig } from "@/features/identity/config";

const collaborators = vi.hoisted(() => ({
  getPublicSupabaseClient: vi.fn(),
}));

vi.mock("@/services/database/server", () => ({
  getPublicSupabaseClient: collaborators.getPublicSupabaseClient,
}));

import { getPublicProfileStudio } from "@/features/profile/server/public-profile-studio";

beforeEach(() => {
  collaborators.getPublicSupabaseClient.mockReset();
});

describe("public profile studio loader", () => {
  it("loads only published config and signs published avatar URL from RPC", async () => {
    const publishedConfig = createDefaultProfileStudioConfig();
    publishedConfig.identity.displayName = "Published Identity";
    publishedConfig.identity.biography = "Published Bio";
    const socialsSection = publishedConfig.layout.desktop.sections.find(
      (section) => section.id === "socials",
    );
    if (socialsSection) socialsSection.visible = false;

    const createSignedUrl = vi.fn().mockResolvedValue({
      data: { signedUrl: "https://signed.example/public-avatar.webp" },
      error: null,
    });
    const client = {
      rpc: vi.fn().mockResolvedValue({
        data: [
          {
            profile_id: "profile-uuid-1",
            slug: "herobrinesiva",
            display_name: "Published Identity",
            biography: "Published Bio",
            published_config: publishedConfig,
            published_version: 3,
            avatar_storage_path: "avatars/2026/public-avatar.webp",
          },
        ],
        error: null,
      }),
      storage: {
        from: vi.fn(() => ({ createSignedUrl })),
      },
    };
    collaborators.getPublicSupabaseClient.mockReturnValue({
      status: "available",
      client,
    });

    const result = await getPublicProfileStudio();
    expect(result).toMatchObject({
      status: "ready",
      profileId: "profile-uuid-1",
      publishedVersion: 3,
      avatarUrl: "https://signed.example/public-avatar.webp",
      config: {
        identity: {
          displayName: "Published Identity",
          biography: "Published Bio",
        },
        layout: {
          desktop: {
            sections: expect.arrayContaining([
              expect.objectContaining({ id: "socials", visible: false }),
            ]),
          },
        },
      },
    });
    expect(createSignedUrl).toHaveBeenCalledWith(
      "avatars/2026/public-avatar.webp",
      300,
    );
  });

  it("falls back safely to legacy profiles row when studio RPC is not installed", async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { code: "PGRST202" },
      }),
      from: vi.fn(() => {
        const chain = {
          select: () => chain,
          eq: () => chain,
          maybeSingle: () =>
            Promise.resolve({
              data: {
                id: "profile-uuid-1",
                slug: "herobrinesiva",
                display_name: "HerobrineSiva",
                biography: null,
              },
              error: null,
            }),
        };
        return chain;
      }),
    };
    collaborators.getPublicSupabaseClient.mockReturnValue({
      status: "available",
      client,
    });

    const result = await getPublicProfileStudio();
    expect(result).toMatchObject({
      status: "ready",
      profileId: "profile-uuid-1",
      avatarUrl: null,
      publishedVersion: 0,
      config: {
        identity: {
          displayName: "HerobrineSiva",
        },
      },
    });
  });

  it("does not silently serve stale legacy profile data when the published RPC fails", async () => {
    const client = {
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { code: "08006" },
      }),
      from: vi.fn(),
    };
    collaborators.getPublicSupabaseClient.mockReturnValue({
      status: "available",
      client,
    });

    await expect(getPublicProfileStudio()).resolves.toEqual({ status: "error" });
    expect(client.from).not.toHaveBeenCalled();
  });
});
