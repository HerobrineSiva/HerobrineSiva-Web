import { describe, expect, it } from "vitest";
import {
  normalizeKnowledgeReferenceUrl,
  slugifyKnowledgeTitle,
  validateKnowledgeNoteInput,
  validateKnowledgeSlug,
} from "@/features/knowledge/server/validation";
import {
  buildKnowledgeTree,
  filterPublicAncestorEligibleNodes,
  getBreadcrumbTrail,
  getSiblingNavigation,
  wouldCreateCycle,
} from "@/features/knowledge/tree-utils";
import type { KnowledgeNoteRecord } from "@/features/knowledge/types";

const rootId = "a1111111-1111-4111-8111-111111111111";
const childId = "b2222222-2222-4222-8222-222222222222";
const grandchildId = "c3333333-3333-4333-8333-333333333333";

function makeNode(overrides: Partial<KnowledgeNoteRecord>): KnowledgeNoteRecord {
  return {
    id: rootId,
    parentId: null,
    slug: "systems",
    title: "Systems",
    description: "Core systems notes",
    icon: "layers",
    body: "Detailed body",
    visibility: "public",
    publicationState: "published",
    sortOrder: 0,
    publishedAt: "2026-12-05T12:00:00Z",
    createdAt: "",
    updatedAt: "",
    references: [],
    ...overrides,
  };
}

describe("Knowledge validation and tree utilities", () => {
  it("validates slugs and generates safe slugs from titles", () => {
    expect(validateKnowledgeSlug("distributed-systems-101")).toBe(
      "distributed-systems-101",
    );
    expect(validateKnowledgeSlug("Invalid Slug!")).toBeNull();
    expect(validateKnowledgeSlug("double--hyphen")).toBeNull();
    expect(slugifyKnowledgeTitle("PostgreSQL & Row Level Security!")).toBe(
      "postgresql-row-level-security",
    );
  });

  it("validates external reference URLs and rejects unsafe schemes or credentials", () => {
    expect(normalizeKnowledgeReferenceUrl("https://postgresql.org/docs/")).toBe(
      "https://postgresql.org/docs/",
    );
    expect(normalizeKnowledgeReferenceUrl("http://example.com")).toBe(
      "http://example.com/",
    );
    expect(normalizeKnowledgeReferenceUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeKnowledgeReferenceUrl("mailto:test@example.com")).toBeNull();
    expect(
      normalizeKnowledgeReferenceUrl("https://user:secret@example.com"),
    ).toBeNull();
  });

  it("validates complete branch payloads with multiple references and rejects invalid inputs", () => {
    const valid = validateKnowledgeNoteInput({
      parentId: rootId,
      title: "Consensus Protocols",
      slug: "consensus-protocols",
      description: "Raft and Paxos fundamentals.",
      icon: "database",
      body: "Leader election and log replication.",
      visibility: "public",
      publicationState: "published",
      sortOrder: 1,
      references: [
        {
          title: "Raft Paper",
          url: "https://raft.github.io/raft.pdf",
          resourceType: "paper",
          sortOrder: 0,
        },
      ],
    });
    expect(valid.success).toBe(true);

    const invalid = validateKnowledgeNoteInput({
      id: rootId,
      parentId: rootId,
      title: "   ",
      slug: "BAD SLUG",
      visibility: "public",
      publicationState: "draft",
      sortOrder: 0,
      references: [
        {
          title: "Unsafe",
          url: "javascript:alert(1)",
          resourceType: "article",
          sortOrder: 0,
        },
      ],
    });
    expect(invalid.success).toBe(false);
    if (!invalid.success) {
      expect(invalid.fieldErrors.parentId).toBeDefined();
      expect(invalid.fieldErrors.title).toBeDefined();
      expect(invalid.fieldErrors.slug).toBeDefined();
      expect(invalid.fieldErrors["references.0.url"]).toBeDefined();
    }
  });

  it("detects direct and indirect circular parent-child relationships", () => {
    const nodes = [
      makeNode({ id: rootId, parentId: null }),
      makeNode({ id: childId, parentId: rootId, slug: "child", title: "Child" }),
      makeNode({
        id: grandchildId,
        parentId: childId,
        slug: "grandchild",
        title: "Grandchild",
      }),
    ];

    expect(wouldCreateCycle(nodes, rootId, rootId)).toBe(true);
    expect(wouldCreateCycle(nodes, rootId, childId)).toBe(true);
    expect(wouldCreateCycle(nodes, rootId, grandchildId)).toBe(true);
    expect(wouldCreateCycle(nodes, grandchildId, rootId)).toBe(false);
    expect(wouldCreateCycle(nodes, childId, null)).toBe(false);
  });

  it("excludes published descendants when an ancestor is private, draft, or archived", () => {
    const nodes = [
      makeNode({
        id: rootId,
        parentId: null,
        visibility: "private",
        publicationState: "published",
      }),
      makeNode({
        id: childId,
        parentId: rootId,
        slug: "child",
        title: "Child",
        visibility: "public",
        publicationState: "published",
      }),
      makeNode({
        id: grandchildId,
        parentId: childId,
        slug: "grandchild",
        title: "Grandchild",
        visibility: "public",
        publicationState: "published",
      }),
    ];

    expect(filterPublicAncestorEligibleNodes(nodes)).toEqual([]);
  });

  it("builds deterministic hierarchical trees, breadcrumbs, and sibling navigation", () => {
    const root = makeNode({ id: rootId, parentId: null, slug: "root", title: "Root" });
    const childA = makeNode({
      id: childId,
      parentId: rootId,
      slug: "child-a",
      title: "Child A",
      sortOrder: 0,
    });
    const childB = makeNode({
      id: grandchildId,
      parentId: rootId,
      slug: "child-b",
      title: "Child B",
      sortOrder: 1,
    });
    const nodes = [childB, root, childA];

    const tree = buildKnowledgeTree(nodes);
    expect(tree).toHaveLength(1);
    expect(tree[0]?.children.map((c) => c.slug)).toEqual(["child-a", "child-b"]);
    expect(getBreadcrumbTrail(nodes, childA.id).map((n) => n.slug)).toEqual([
      "root",
      "child-a",
    ]);
    expect(getSiblingNavigation(nodes, childA)).toMatchObject({
      parent: expect.objectContaining({ id: rootId }),
      prevSibling: null,
      nextSibling: expect.objectContaining({ id: grandchildId }),
    });
  });
});
