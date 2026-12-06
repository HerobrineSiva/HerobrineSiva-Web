import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getPublicSupabaseClient: vi.fn(),
}));

vi.mock("@/services/database/server", () => ({
  getPublicSupabaseClient: mocks.getPublicSupabaseClient,
}));

import {
  getPublicProjectBySlug,
  getPublicProjects,
} from "@/features/projects/server/public-repository";

function createQueryChain(result: { data: unknown; error: unknown }) {
  const filters: unknown[] = [];
  const selections: string[] = [];
  const chain = {
    select(columns: string) {
      selections.push(columns);
      return chain;
    },
    eq(column: string, value: unknown) {
      filters.push([column, value]);
      return chain;
    },
    in() {
      return chain;
    },
    order() {
      return chain;
    },
    maybeSingle() {
      return Promise.resolve(result);
    },
    then(
      resolve: (value: { data: unknown; error: unknown }) => unknown,
      reject?: (reason: unknown) => unknown,
    ) {
      return Promise.resolve(result).then(resolve, reject);
    },
    filters,
    selections,
  };
  return chain;
}

beforeEach(() => {
  mocks.getPublicSupabaseClient.mockReset();
});

describe("Projects public repository", () => {
  it("filters strictly to public, published projects and signs ready public images", async () => {
    const projectId = "a1111111-1111-4111-8111-111111111111";
    const projectsChain = createQueryChain({
      data: [
        {
          id: projectId,
          slug: "legacy-archive",
          title: "Legacy Archive",
          summary: "Summary",
          overview: "Overview",
          status: "complete",
          year: 2026,
          source_url: "https://github.com/herobrinesiva/archive",
          demo_url: "https://archive.example.com",
          featured: true,
          sort_order: 0,
          created_at: "2026-12-06T00:00:00Z",
        },
      ],
      error: null,
    });

    const createSignedUrl = vi.fn().mockResolvedValue({
      data: { signedUrl: "https://storage.example/cover.png" },
      error: null,
    });

    const mediaChain = createQueryChain({
      data: [
        {
          project_id: projectId,
          media_id: "b1111111-1111-4111-8111-111111111111",
          purpose: "cover",
          sort_order: 0,
          media: {
            id: "b1111111-1111-4111-8111-111111111111",
            storage_bucket: "archive-private",
            storage_path: "projects/2026/cover.png",
            alt_text: "Cover",
            media_type: "image",
            state: "ready",
            visibility: "public",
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
            storage_path: "projects/2026/private.png",
            alt_text: "Private",
            media_type: "image",
            state: "ready",
            visibility: "private",
          },
        },
        {
          project_id: projectId,
          media_id: "b3333333-3333-4333-8333-333333333333",
          purpose: "gallery",
          sort_order: 2,
          media: {
            id: "b3333333-3333-4333-8333-333333333333",
            storage_bucket: "archive-private",
            storage_path: "projects/2026/pending.png",
            alt_text: "Pending",
            media_type: "image",
            state: "pending",
            visibility: "public",
          },
        },
      ],
      error: null,
    });

    const from = vi.fn((table: string) => {
      if (table === "projects") return projectsChain;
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
      if (table === "project_media") {
        return mediaChain;
      }
      throw new Error(`Unexpected table ${table}`);
    });

    mocks.getPublicSupabaseClient.mockReturnValueOnce({
      status: "available",
      client: {
        from,
        storage: { from: () => ({ createSignedUrl }) },
      },
    });

    const result = await getPublicProjects();
    expect(projectsChain.filters).toContainEqual(["visibility", "public"]);
    expect(projectsChain.filters).toContainEqual([
      "publication_state",
      "published",
    ]);
    expect(mediaChain.selections).toContain(
      "project_id,media_id,purpose,sort_order,media:media!project_media_media_id_fkey(id,storage_bucket,storage_path,alt_text,media_type,state,visibility)",
    );
    expect(createSignedUrl).toHaveBeenCalledTimes(1);
    expect(createSignedUrl).toHaveBeenCalledWith(
      "projects/2026/cover.png",
      300,
    );
    expect(result).toEqual({
      status: "ready",
      projects: [
        {
          id: projectId,
          slug: "legacy-archive",
          title: "Legacy Archive",
          summary: "Summary",
          overview: "Overview",
          technologies: ["Next.js"],
          categories: ["Web"],
          status: "Complete",
          year: 2026,
          featured: true,
          imageSrc: "https://storage.example/cover.png",
          imageAlt: "Cover",
          images: [
            {
              url: "https://storage.example/cover.png",
              altText: "Cover",
              purpose: "cover",
            },
          ],
          sourceUrl: "https://github.com/herobrinesiva/archive",
          demoUrl: "https://archive.example.com",
        },
      ],
    });
  });

  it("returns not_found for invalid slugs without querying the database", async () => {
    await expect(getPublicProjectBySlug("INVALID SLUG")).resolves.toEqual({
      status: "not_found",
    });
    expect(mocks.getPublicSupabaseClient).not.toHaveBeenCalled();
  });

  it("uses the explicit media foreign key and public publication filters for details", async () => {
    const projectsChain = createQueryChain({
      data: {
        id: "a1111111-1111-4111-8111-111111111111",
        slug: "legacy-archive",
        title: "Legacy Archive",
        summary: "Summary",
        overview: "Overview",
        status: "complete",
        year: 2026,
        featured: false,
      },
      error: null,
    });
    const mediaChain = createQueryChain({ data: [], error: null });
    const from = vi.fn((table: string) => {
      if (table === "projects") return projectsChain;
      if (table === "project_media") return mediaChain;
      return createQueryChain({ data: [], error: null });
    });

    mocks.getPublicSupabaseClient.mockReturnValueOnce({
      status: "available",
      client: {
        from,
        storage: { from: () => ({ createSignedUrl: vi.fn() }) },
      },
    });

    await expect(
      getPublicProjectBySlug("legacy-archive"),
    ).resolves.toMatchObject({ status: "ready" });
    expect(projectsChain.filters).toContainEqual(["visibility", "public"]);
    expect(projectsChain.filters).toContainEqual([
      "publication_state",
      "published",
    ]);
    expect(mediaChain.selections).toContain(
      "media_id,purpose,sort_order,media:media!project_media_media_id_fkey(id,storage_bucket,storage_path,alt_text,media_type,state,visibility)",
    );
  });
});
