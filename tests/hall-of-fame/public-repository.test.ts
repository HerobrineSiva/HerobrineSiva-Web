import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getPublicSupabaseClient: vi.fn(),
}));

vi.mock("@/services/database/server", () => ({
  getPublicSupabaseClient: mocks.getPublicSupabaseClient,
}));

import { getPublicHallOfFameFeed } from "@/features/hall-of-fame/server/public-repository";

beforeEach(() => {
  mocks.getPublicSupabaseClient.mockReset();
});

describe("Hall of Fame public repository", () => {
  it("returns unavailable when public Supabase client is not configured", async () => {
    mocks.getPublicSupabaseClient.mockReturnValueOnce({
      status: "unavailable",
    });

    await expect(getPublicHallOfFameFeed()).resolves.toEqual({
      status: "unavailable",
    });
  });

  it("rejects malformed cursors without querying the database", async () => {
    const rpc = vi.fn();
    mocks.getPublicSupabaseClient.mockReturnValueOnce({
      status: "available",
      client: { rpc },
    });

    await expect(
      getPublicHallOfFameFeed({
        id: "not-a-uuid",
        publishedAt: "2026-12-05T08:00:00Z",
      }),
    ).resolves.toEqual({ status: "error" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("returns migration_missing when get_hall_of_fame_feed RPC is absent", async () => {
    mocks.getPublicSupabaseClient.mockReturnValueOnce({
      status: "available",
      client: {
        rpc: vi.fn().mockResolvedValue({
          data: null,
          error: { code: "PGRST202", message: "Could not find the function" },
        }),
      },
    });

    await expect(getPublicHallOfFameFeed()).resolves.toEqual({
      status: "migration_missing",
    });
  });

  it("paginates 8 posts per page and signs gallery URLs", async () => {
    const rows = Array.from({ length: 9 }, (_, index) => ({
      id: `a1111111-1111-4111-8111-11111111110${index}`,
      title: `Post ${index}`,
      body: `Story ${index}`,
      published_at: `2026-12-0${9 - index}T10:00:00Z`,
      images:
        index === 0
          ? [
              {
                storage_bucket: "archive-private",
                storage_path:
                  "gallery/2026/11111111-1111-4111-8111-111111111111.webp",
                alt_text: "Moment photo",
              },
            ]
          : [],
    }));

    const createSignedUrl = vi.fn().mockResolvedValue({
      data: { signedUrl: "https://storage.example/public-signed.webp" },
      error: null,
    });
    const rpc = vi.fn().mockResolvedValue({ data: rows, error: null });

    mocks.getPublicSupabaseClient.mockReturnValueOnce({
      status: "available",
      client: {
        rpc,
        storage: { from: () => ({ createSignedUrl }) },
      },
    });

    const result = await getPublicHallOfFameFeed();
    expect(rpc).toHaveBeenCalledWith("get_hall_of_fame_feed", {
      p_limit: 9,
      p_before_published_at: null,
      p_before_id: null,
    });
    expect(result.status).toBe("ready");
    if (result.status === "ready") {
      expect(result.posts).toHaveLength(8);
      expect(result.hasMore).toBe(true);
      expect(result.nextCursor).toEqual({
        id: rows[7].id,
        publishedAt: rows[7].published_at,
      });
      expect(result.posts[0].images).toEqual([
        {
          url: "https://storage.example/public-signed.webp",
          altText: "Moment photo",
        },
      ]);
      expect(createSignedUrl).toHaveBeenCalledWith(
        "gallery/2026/11111111-1111-4111-8111-111111111111.webp",
        300,
      );
    }
  });

  it("omits an image whose signed URL fails while preserving valid images and posts", async () => {
    const failedPath =
      "gallery/2026/11111111-1111-4111-8111-111111111111.jpg";
    const validPath =
      "gallery/2026/22222222-2222-4222-8222-222222222222.png";
    const createSignedUrl = vi
      .fn()
      .mockResolvedValueOnce({
        data: null,
        error: { message: "Object not found" },
      })
      .mockResolvedValueOnce({
        data: { signedUrl: "https://storage.example/valid.png" },
        error: null,
      });

    mocks.getPublicSupabaseClient.mockReturnValueOnce({
      status: "available",
      client: {
        rpc: vi.fn().mockResolvedValue({
          data: [
            {
              id: "a1111111-1111-4111-8111-111111111111",
              title: "Resilient story",
              body: "One photo missing, one intact.",
              published_at: "2026-12-05T10:00:00Z",
              images: [
                {
                  storage_bucket: "archive-private",
                  storage_path: failedPath,
                  alt_text: "Missing photo",
                },
                {
                  storage_bucket: "archive-private",
                  storage_path: validPath,
                  alt_text: "Valid photo",
                },
              ],
            },
          ],
          error: null,
        }),
        storage: { from: () => ({ createSignedUrl }) },
      },
    });

    const result = await getPublicHallOfFameFeed();
    expect(result.status).toBe("ready");
    if (result.status === "ready") {
      expect(result.posts).toHaveLength(1);
      expect(result.posts[0].images).toEqual([
        {
          url: "https://storage.example/valid.png",
          altText: "Valid photo",
        },
      ]);
      expect(JSON.stringify(result)).not.toContain(failedPath);
    }
  });
});
