import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { KnowledgeDetail } from "@/features/knowledge/components/knowledge-detail";
import { KnowledgeExplorer } from "@/features/knowledge/components/knowledge-explorer";
import { buildKnowledgeTree } from "@/features/knowledge/tree-utils";
import type { KnowledgeNoteRecord } from "@/features/knowledge/types";

const rootId = "a1111111-1111-4111-8111-111111111111";
const childId = "b2222222-2222-4222-8222-222222222222";

const sampleNodes: KnowledgeNoteRecord[] = [
  {
    id: rootId,
    parentId: null,
    slug: "systems",
    title: "Systems Engineering",
    description: "Foundational systems architecture.",
    icon: "layers",
    body: "Root overview paragraph.",
    visibility: "public",
    publicationState: "published",
    sortOrder: 0,
    publishedAt: "2026-12-05T10:00:00Z",
    createdAt: "",
    updatedAt: "",
    references: [],
  },
  {
    id: childId,
    parentId: rootId,
    slug: "postgresql-rls",
    title: "PostgreSQL RLS",
    description: "Row-level security patterns.",
    icon: "database",
    body: "Policies enforce tenant and owner boundaries.\n\nSecurity definer helpers run cleanly.",
    visibility: "public",
    publicationState: "published",
    sortOrder: 0,
    publishedAt: "2026-12-05T10:00:00Z",
    createdAt: "",
    updatedAt: "",
    references: [
      {
        id: "ref-1",
        knowledgeNoteId: childId,
        title: "PostgreSQL Row Security Docs",
        url: "https://www.postgresql.org/docs/current/ddl-rowsecurity.html",
        resourceType: "documentation",
        sortOrder: 0,
      },
    ],
  },
];

describe("Public Knowledge Explorer and Detail", () => {
  it("renders interactive hierarchy, search, expand/collapse, and safe external links", () => {
    render(
      <KnowledgeExplorer
        result={{
          status: "ready",
          nodes: sampleNodes,
          tree: buildKnowledgeTree(sampleNodes),
        }}
      />,
    );

    expect(screen.getByRole("heading", { name: "Knowledge Archive" })).toBeInTheDocument();
    expect(screen.getByText("PostgreSQL RLS")).toBeInTheDocument();

    // Collapse root hides child branch
    fireEvent.click(
      screen.getByRole("button", { name: "Collapse Systems Engineering" }),
    );
    expect(screen.queryByText("PostgreSQL RLS")).not.toBeInTheDocument();

    // Search expands matching nested branch and shows ancestor breadcrumb
    fireEvent.change(screen.getByPlaceholderText("Search branches, topics, or notes…"), {
      target: { value: "RLS" },
    });
    expect(screen.getByText("PostgreSQL RLS")).toBeInTheDocument();
    expect(screen.getByText("Systems Engineering / PostgreSQL RLS")).toBeInTheDocument();
  });

  it("renders branch detail breadcrumbs, body paragraphs, safe references, and parent navigation", () => {
    render(
      <KnowledgeDetail
        detail={{
          node: sampleNodes[1]!,
          breadcrumbs: sampleNodes,
          parent: sampleNodes[0]!,
          prevSibling: null,
          nextSibling: null,
          children: [],
        }}
      />,
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "PostgreSQL RLS" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Policies enforce tenant and owner boundaries."),
    ).toBeInTheDocument();

    const refLink = screen.getByRole("link", {
      name: "PostgreSQL Row Security Docs ↗",
    });
    expect(refLink).toHaveAttribute("target", "_blank");
    expect(refLink).toHaveAttribute("rel", "noopener noreferrer");
    expect(
      screen.getByRole("link", { name: "↑ Parent: Systems Engineering" }),
    ).toHaveAttribute("href", "/knowledge/systems");
  });
});
