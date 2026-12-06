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

import { getProjectsAdminData } from "@/features/projects/server/admin-repository";

function createQueryChain(result: { data: unknown; error: unknown }) {
  const chain = {
    select() {
      return chain;
    },
    order() {
      return chain;
    },
    then(
      resolve: (value: { data: unknown; error: unknown }) => unknown,
      reject?: (reason: unknown) => unknown,
    ) {
      return Promise.resolve(result).then(resolve, reject);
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

describe("Projects admin repository", () => {
  it("returns forbidden for non-admin sessions", async () => {
    mocks.requireAdmin.mockResolvedValueOnce({
      subject: "visitor-id",
      role: "visitor",
    });

    await expect(getProjectsAdminData()).resolves.toEqual({
      status: "forbidden",
    });
  });

  it("returns unavailable when the admin database client is unavailable", async () => {
    mocks.getAdminSupabaseClient.mockResolvedValueOnce({
      status: "unavailable",
    });

    await expect(getProjectsAdminData()).resolves.toEqual({
      status: "unavailable",
    });
  });

  it("maps project relations and omits failed signed URLs without exposing storage paths", async () => {
    const projectId = "a1111111-1111-4111-8111-111111111111";
    const missingPath = "projects/2026/missing.png";
    const validPath = "projects/2026/valid.png";

    const createSignedUrl = vi
      .fn()
      .mockResolvedValueOnce({ data: null, error: { message: "Not found" } })
      .mockResolvedValueOnce({
        data: { signedUrl: "https://storage.example/valid.png" },
        error: null,
      });

    const from = vi.fn((table: string) => {
      if (table === "projects") {
        return createQueryChain({
          data: [
            {
              id: projectId,
              slug: "legacy-archive",
              title: "Legacy Archive",
              summary: "Summary",
              overview: "Overview",
              status: "in_progress",
              year: 2026,
              source_url: "https://github.com/herobrinesiva/archive",
              demo_url: null,
              visibility: "public",
              publication_state: "published",
              featured: true,
              sort_order: 1,
              published_at: "2026-12-06T00:00:00Z",
              created_at: "2026-12-06T00:00:00Z",
              updated_at: "2026-12-06T00:00:00Z",
            },
          ],
          error: null,
        });
      }
      if (table === "project_categories") {
        return createQueryChain({
          data: [{ project_id: projectId, category: "web", sort_order: 0 }],
          error: null,
        });
      }
      if (table === "project_technologies") {
        return createQueryChain({
          data: [{ project_id: projectId, label: "Next.js", sort_order: 0 }],
          error: null,
        });
      }
      if (table === "project_case_studies") {
        return createQueryChain({
          data: [
            {
              project_id: projectId,
              challenge: "Scale securely",
              approach: "RLS + RPC",
              outcome: "Verified",
              lessons_learned: null,
            },
          ],
          error: null,
        });
      }
      if (table === "project_media") {
        return createQueryChain({
          data: [
            {
              project_id: projectId,
              media_id: "b1111111-1111-4111-8111-111111111111",
              purpose: "cover",
              sort_order: 0,
              media: {
                id: "b1111111-1111-4111-8111-111111111111",
                storage_bucket: "archive-private",
                storage_path: missingPath,
                media_type: "image",
                state: "ready",
                original_filename: "missing.png",
                alt_text: "Missing",
              },
            },
            {
              project_id: projectId,
              media_id: "b2222222-2222-4222-8222-222222222222",
              purpose: "gallery",
              sort_order: 1,
              media: {
                id: "b2222222-2222-4222-8222-222222222222",
                storage_bucket: "archive-private",
                storage_path: validPath,
                media_type: "image",
                state: "ready",
                original_filename: "valid.png",
                alt_text: "Valid screenshot",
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

    const result = await getProjectsAdminData();
    expect(result.status).toBe("ready");
    if (result.status === "ready") {
      expect(result.records).toHaveLength(1);
      expect(result.records[0].images).toEqual([
        {
          mediaId: "b2222222-2222-4222-8222-222222222222",
          url: "https://storage.example/valid.png",
          altText: "Valid screenshot",
          filename: "valid.png",
          purpose: "gallery",
        },
      ]);
      expect(JSON.stringify(result)).not.toContain(missingPath);
    }
  });
});
