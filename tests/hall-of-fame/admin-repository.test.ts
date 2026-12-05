import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  getAdminSupabaseClient: vi.fn(),
}));

vi.mock("@/features/auth/server/access", () => ({
  requireAdmin: mocks.requireAdmin,
}));
vi.mock("@/services/database/server", () => ({
  getAdminSupabaseClient: mocks.getAdminSupabaseClient,
}));

import { getHallOfFameAdminData } from "@/features/hall-of-fame/server/admin-repository";

function createQueryChain(result: { data: unknown; error: unknown; count?: number | null }) {
  const resolved = {
    ...result,
    count:
      result.count !== undefined
        ? result.count
        : Array.isArray(result.data)
          ? result.data.length
          : null,
  };
  const chain = {
    select() {
      return chain;
    },
    order() {
      return chain;
    },
    range() {
      return chain;
    },
    in() {
      return chain;
    },
    then(
      resolve: (value: { data: unknown; error: unknown; count: number | null }) => unknown,
      reject?: (reason: unknown) => unknown,
    ) {
      return Promise.resolve(resolved).then(resolve, reject);
    },
  };
  return chain;
}

beforeEach(() => {
  mocks.requireAdmin.mockReset().mockResolvedValue({
    subject: "owner-id",
    role: "owner",
  });
  mocks.getAdminSupabaseClient.mockReset();
});

describe("Hall of Fame admin repository", () => {
  it("returns forbidden for non-owner admin sessions", async () => {
    mocks.requireAdmin.mockResolvedValueOnce({
      subject: "admin-id",
      role: "admin",
    });

    await expect(getHallOfFameAdminData()).resolves.toEqual({
      status: "forbidden",
    });
    expect(mocks.getAdminSupabaseClient).not.toHaveBeenCalled();
  });

  it("returns unavailable when the admin database client is unavailable", async () => {
    mocks.getAdminSupabaseClient.mockResolvedValueOnce({
      status: "unavailable",
    });

    await expect(getHallOfFameAdminData()).resolves.toEqual({
      status: "unavailable",
    });
  });

  it("detects missing migration when hall_of_fame_posts does not exist", async () => {
    mocks.getAdminSupabaseClient.mockResolvedValueOnce({
      status: "available",
      client: {
        from: () =>
          createQueryChain({
            data: null,
            error: { code: "42P01", message: "relation does not exist" },
          }),
      },
    });

    await expect(getHallOfFameAdminData()).resolves.toEqual({
      status: "migration_missing",
    });
  });

  it("maps posts and signed gallery images", async () => {
    const postId = "a1111111-1111-4111-8111-111111111111";
    const mediaId = "b2222222-2222-4222-8222-222222222222";
    const storagePath =
      "gallery/2026/11111111-1111-4111-8111-111111111111.jpg";

    const createSignedUrl = vi.fn().mockResolvedValue({
      data: { signedUrl: "https://storage.example/signed.jpg" },
      error: null,
    });

    const from = vi.fn((table: string) => {
      if (table === "hall_of_fame_posts") {
        return createQueryChain({
          data: [
            {
              id: postId,
              title: "Milestone",
              body: "Story body",
              publication_state: "draft",
              visibility: "private",
              published_at: null,
              created_at: "2026-12-05T08:00:00Z",
              updated_at: "2026-12-05T08:00:00Z",
            },
          ],
          error: null,
        });
      }
      if (table === "hall_of_fame_post_media") {
        return createQueryChain({
          data: [
            {
              post_id: postId,
              media_id: mediaId,
              sort_order: 0,
              media: {
                id: mediaId,
                storage_bucket: "archive-private",
                storage_path: storagePath,
                mime_type: "image/jpeg",
                media_type: "image",
                original_filename: "summit.jpg",
                alt_text: "Summit photo",
                state: "ready",
              },
            },
          ],
          error: null,
        });
      }
      throw new Error(`Unexpected table ${table}`);
    });

    mocks.getAdminSupabaseClient.mockResolvedValueOnce({
      status: "available",
      client: {
        from,
        storage: { from: () => ({ createSignedUrl }) },
      },
    });

    const result = await getHallOfFameAdminData();
    expect(result).toEqual({
      status: "ready",
      posts: [
        {
          id: postId,
          title: "Milestone",
          body: "Story body",
          publicationState: "draft",
          publishedAt: null,
          createdAt: "2026-12-05T08:00:00Z",
          updatedAt: "2026-12-05T08:00:00Z",
          images: [
            {
              mediaId,
              url: "https://storage.example/signed.jpg",
              altText: "Summit photo",
              filename: "summit.jpg",
            },
          ],
        },
      ],
    });
    expect(createSignedUrl).toHaveBeenCalledWith(storagePath, 900);
  });

  it("omits an image whose signed URL fails while preserving the post and valid images", async () => {
    const postId = "a1111111-1111-4111-8111-111111111111";
    const missingMediaId = "b1111111-1111-4111-8111-111111111111";
    const validMediaId = "b2222222-2222-4222-8222-222222222222";
    const missingPath =
      "gallery/2026/11111111-1111-4111-8111-111111111111.jpg";
    const validPath =
      "gallery/2026/22222222-2222-4222-8222-222222222222.webp";

    const createSignedUrl = vi
      .fn()
      .mockResolvedValueOnce({
        data: null,
        error: { message: "Object not found" },
      })
      .mockResolvedValueOnce({
        data: { signedUrl: "https://storage.example/valid-admin.webp" },
        error: null,
      });

    const from = vi.fn((table: string) => {
      if (table === "hall_of_fame_posts") {
        return createQueryChain({
          data: [
            {
              id: postId,
              title: "Partial gallery",
              body: "Story remains intact.",
              publication_state: "published",
              published_at: "2026-12-05T10:00:00Z",
              created_at: "2026-12-05T08:00:00Z",
              updated_at: "2026-12-05T09:00:00Z",
            },
          ],
          error: null,
        });
      }
      if (table === "hall_of_fame_post_media") {
        return createQueryChain({
          data: [
            {
              post_id: postId,
              media_id: missingMediaId,
              sort_order: 0,
              media: {
                id: missingMediaId,
                storage_bucket: "archive-private",
                storage_path: missingPath,
                mime_type: "image/jpeg",
                media_type: "image",
                original_filename: "missing.jpg",
                alt_text: "Missing",
                state: "ready",
              },
            },
            {
              post_id: postId,
              media_id: validMediaId,
              sort_order: 1,
              media: {
                id: validMediaId,
                storage_bucket: "archive-private",
                storage_path: validPath,
                mime_type: "image/webp",
                media_type: "image",
                original_filename: "valid.webp",
                alt_text: "Valid",
                state: "ready",
              },
            },
          ],
          error: null,
        });
      }
      throw new Error(`Unexpected table ${table}`);
    });

    mocks.getAdminSupabaseClient.mockResolvedValueOnce({
      status: "available",
      client: {
        from,
        storage: { from: () => ({ createSignedUrl }) },
      },
    });

    const result = await getHallOfFameAdminData();
    expect(result).toEqual({
      status: "ready",
      posts: [
        {
          id: postId,
          title: "Partial gallery",
          body: "Story remains intact.",
          publicationState: "published",
          publishedAt: "2026-12-05T10:00:00Z",
          createdAt: "2026-12-05T08:00:00Z",
          updatedAt: "2026-12-05T09:00:00Z",
          images: [
            {
              mediaId: validMediaId,
              url: "https://storage.example/valid-admin.webp",
              altText: "Valid",
              filename: "valid.webp",
            },
          ],
        },
      ],
    });
    expect(JSON.stringify(result)).not.toContain(missingPath);
  });
});
