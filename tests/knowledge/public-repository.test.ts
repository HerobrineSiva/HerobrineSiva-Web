import { beforeEach, describe, expect, it, vi } from "vitest";

const collaborators = vi.hoisted(() => ({
  getPublicSupabaseClient: vi.fn(),
}));

vi.mock("@/services/database/server", () => ({
  getPublicSupabaseClient: collaborators.getPublicSupabaseClient,
}));

import {
  getPublicKnowledgeBranchBySlug,
  getPublicKnowledgeTree,
} from "@/features/knowledge/server/public-repository";

const rootPublicId = "a1111111-1111-4111-8111-111111111111";
const childPublicId = "b2222222-2222-4222-8222-222222222222";
const rootPrivateId = "c3333333-3333-4333-8333-333333333333";
const childUnderPrivateId = "d4444444-4444-4444-8444-444444444444";

function createPublicClient(
  notesData: unknown[],
  refsData: unknown[],
  notesError: unknown = null,
) {
  const queryCalls: { table: string; filters: unknown[] }[] = [];
  const client = {
    from: vi.fn((table: string) => {
      const filters: unknown[] = [];
      const chain = {
        select: () => chain,
        eq: (col: string, val: unknown) => {
          filters.push([col, val]);
          return chain;
        },
        in: (col: string, val: unknown) => {
          filters.push(["in", col, val]);
          return chain;
        },
        order: () => chain,
        then: <T>(
          resolve: (val: { data: unknown[]; error: unknown }) => T,
        ) => {
          queryCalls.push({ table, filters: [...filters] });
          return Promise.resolve({
            data: table === "knowledge_notes" ? notesData : refsData,
            error: table === "knowledge_notes" ? notesError : null,
          }).then(resolve);
        },
      };
      return chain;
    }),
  };

  return { client, queryCalls };
}

beforeEach(() => {
  collaborators.getPublicSupabaseClient.mockReset();
});

describe("Public knowledge repository", () => {
  it("excludes private/draft branches and hides published children under unpublished ancestors", async () => {
    const mock = createPublicClient(
      [
        {
          id: rootPublicId,
          parent_id: null,
          slug: "systems",
          title: "Systems",
          description: "Systems engineering",
          icon: "layers",
          body: "Root notes",
          visibility: "public",
          publication_state: "published",
          sort_order: 0,
        },
        {
          id: childPublicId,
          parent_id: rootPublicId,
          slug: "storage",
          title: "Storage",
          description: "Storage engines",
          icon: "database",
          body: "B-Trees and LSM trees",
          visibility: "public",
          publication_state: "published",
          sort_order: 0,
        },
        {
          id: rootPrivateId,
          parent_id: null,
          slug: "secret-root",
          title: "Secret Root",
          description: null,
          icon: null,
          body: "Hidden",
          visibility: "private",
          publication_state: "draft",
          sort_order: 1,
        },
        // Published child under a private/draft parent
        {
          id: childUnderPrivateId,
          parent_id: rootPrivateId,
          slug: "leaked-child",
          title: "Leaked Child",
          description: "Should not appear publicly",
          icon: null,
          body: "Hidden subtree",
          visibility: "public",
          publication_state: "published",
          sort_order: 0,
        },
      ],
      [
        {
          id: "ref-1",
          knowledge_note_id: childPublicId,
          title: "SQLite B-Tree",
          url: "https://www.sqlite.org/btreemodule.html",
          resource_type: "documentation",
          sort_order: 0,
        },
        {
          id: "ref-unsafe",
          knowledge_note_id: childPublicId,
          title: "Unsafe",
          url: "javascript:alert(1)",
          resource_type: "article",
          sort_order: 1,
        },
        {
          id: "ref-hidden",
          knowledge_note_id: childUnderPrivateId,
          title: "Private Ref",
          url: "https://example.com/private",
          resource_type: "article",
          sort_order: 0,
        },
      ],
    );

    collaborators.getPublicSupabaseClient.mockReturnValue({
      status: "available",
      client: mock.client,
    });

    const treeResult = await getPublicKnowledgeTree();
    expect(treeResult.status).toBe("ready");
    if (treeResult.status === "ready") {
      expect(treeResult.nodes.map((n) => n.slug)).toEqual(["systems", "storage"]);
      expect(treeResult.tree).toHaveLength(1);
      expect(treeResult.tree[0]?.children[0]?.references).toEqual([
        {
          id: "ref-1",
          knowledgeNoteId: childPublicId,
          title: "SQLite B-Tree",
          url: "https://www.sqlite.org/btreemodule.html",
          resourceType: "documentation",
          sortOrder: 0,
        },
      ]);
    }

    // Verify references query only requested eligible IDs
    const refCall = mock.queryCalls.find((c) => c.table === "knowledge_references");
    expect(refCall?.filters).toContainEqual([
      "in",
      "knowledge_note_id",
      [rootPublicId, childPublicId],
    ]);

    // Eligible branch detail resolves with breadcrumbs & parent
    const detail = await getPublicKnowledgeBranchBySlug("storage");
    expect(detail?.node.slug).toBe("storage");
    expect(detail?.breadcrumbs.map((b) => b.slug)).toEqual(["systems", "storage"]);
    expect(detail?.parent?.slug).toBe("systems");

    // Ineligible branches (private, draft, child of private, or bad slug) return null
    await expect(getPublicKnowledgeBranchBySlug("secret-root")).resolves.toBeNull();
    await expect(getPublicKnowledgeBranchBySlug("leaked-child")).resolves.toBeNull();
    await expect(getPublicKnowledgeBranchBySlug("INVALID SLUG")).resolves.toBeNull();
  });

  it("distinguishes missing tables from undefined-column schema drift", async () => {
    const missingTable = createPublicClient([], [], { code: "42P01" });
    collaborators.getPublicSupabaseClient.mockReturnValue({
      status: "available",
      client: missingTable.client,
    });
    await expect(getPublicKnowledgeTree()).resolves.toEqual({
      status: "ready",
      nodes: [],
      tree: [],
    });

    const schemaDrift = createPublicClient([], [], { code: "42703" });
    collaborators.getPublicSupabaseClient.mockReturnValue({
      status: "available",
      client: schemaDrift.client,
    });
    await expect(getPublicKnowledgeTree()).resolves.toEqual({
      status: "error",
    });
  });
});
