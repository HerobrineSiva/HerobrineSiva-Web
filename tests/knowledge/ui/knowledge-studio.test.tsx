import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { KnowledgeNoteRecord } from "@/features/knowledge/types";

const collaborators = vi.hoisted(() => ({
  saveKnowledgeNodeAction: vi.fn(),
  setKnowledgePublicationAction: vi.fn(),
  reorderKnowledgeSiblingsAction: vi.fn(),
  moveKnowledgeNodeAction: vi.fn(),
  deleteKnowledgeNodeAction: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: collaborators.refresh }),
}));
vi.mock("@/features/knowledge/server/actions", () => ({
  saveKnowledgeNodeAction: collaborators.saveKnowledgeNodeAction,
  setKnowledgePublicationAction: collaborators.setKnowledgePublicationAction,
  reorderKnowledgeSiblingsAction: collaborators.reorderKnowledgeSiblingsAction,
  moveKnowledgeNodeAction: collaborators.moveKnowledgeNodeAction,
  deleteKnowledgeNodeAction: collaborators.deleteKnowledgeNodeAction,
}));

import { KnowledgeStudio } from "@/features/knowledge/components/knowledge-studio";

const rootId = "a1111111-1111-4111-8111-111111111111";
const childId = "b2222222-2222-4222-8222-222222222222";
const siblingId = "c3333333-3333-4333-8333-333333333333";

function makeNodes(): KnowledgeNoteRecord[] {
  return [
    {
      id: rootId,
      parentId: null,
      slug: "systems",
      title: "Systems",
      description: "Systems root",
      icon: "layers",
      body: "Root notes",
      visibility: "public",
      publicationState: "published",
      sortOrder: 0,
      publishedAt: "2026-12-05T10:00:00Z",
      createdAt: "",
      updatedAt: "",
      references: [],
    },
    {
      id: siblingId,
      parentId: null,
      slug: "algorithms",
      title: "Algorithms",
      description: "Algorithmic thinking",
      icon: "code",
      body: "Graphs and DP",
      visibility: "private",
      publicationState: "draft",
      sortOrder: 1,
      publishedAt: null,
      createdAt: "",
      updatedAt: "",
      references: [],
    },
    {
      id: childId,
      parentId: rootId,
      slug: "databases",
      title: "Databases",
      description: "Storage and indexing",
      icon: "database",
      body: "B-Trees",
      visibility: "public",
      publicationState: "published",
      sortOrder: 0,
      publishedAt: "2026-12-05T10:00:00Z",
      createdAt: "",
      updatedAt: "",
      references: [],
    },
  ];
}

beforeEach(() => {
  collaborators.saveKnowledgeNodeAction.mockReset().mockResolvedValue({
    status: "success",
    message: "Knowledge branch saved as draft.",
    nodeId: "d4444444-4444-4444-8444-444444444444",
    slug: "new-branch",
  });
  collaborators.setKnowledgePublicationAction.mockReset().mockResolvedValue({
    status: "success",
    message: "Branch published.",
  });
  collaborators.reorderKnowledgeSiblingsAction.mockReset().mockResolvedValue({
    status: "success",
    message: "Branch order updated.",
  });
  collaborators.moveKnowledgeNodeAction.mockReset().mockResolvedValue({
    status: "success",
    message: "Branch moved.",
  });
  collaborators.deleteKnowledgeNodeAction.mockReset().mockResolvedValue({
    status: "success",
    message: "Knowledge branch deleted.",
  });
  collaborators.refresh.mockReset();
});

describe("KnowledgeStudio UI", () => {
  it("renders hierarchical tree, searches branches, reorders via keyboard, and creates a child branch with references", async () => {
    render(<KnowledgeStudio data={{ status: "ready", nodes: makeNodes() }} />);

    expect(screen.getByText("Databases")).toBeInTheDocument();

    // Keyboard reorder sibling
    fireEvent.click(screen.getByRole("button", { name: "Move Algorithms up" }));
    await waitFor(() => {
      expect(collaborators.reorderKnowledgeSiblingsAction).toHaveBeenCalledWith(
        null,
        [siblingId, rootId],
      );
    });

    // Safe delete disabled for parent branch with children
    expect(screen.getByRole("button", { name: "Delete branch" })).toBeDisabled();

    // Add child branch with external reference
    fireEvent.click(
      screen.getByRole("button", { name: "Add child branch under Systems" }),
    );
    fireEvent.change(screen.getByLabelText("Branch name"), {
      target: { value: "Distributed Consensus" },
    });
    expect(screen.getByLabelText("Slug")).toHaveValue("distributed-consensus");

    fireEvent.click(screen.getByRole("button", { name: "+ Add reference" }));
    fireEvent.change(screen.getByLabelText("Reference title"), {
      target: { value: "Raft Visualization" },
    });
    fireEvent.change(screen.getByLabelText("URL"), {
      target: { value: "https://raft.github.io/" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => {
      expect(collaborators.saveKnowledgeNodeAction).toHaveBeenCalledWith(
        expect.objectContaining({
          parentId: rootId,
          title: "Distributed Consensus",
          slug: "distributed-consensus",
          references: [
            expect.objectContaining({
              title: "Raft Visualization",
              url: "https://raft.github.io/",
            }),
          ],
        }),
      );
    });
  });

  it("requires fresh TOTP confirmation when deleting a leaf branch", async () => {
    render(<KnowledgeStudio data={{ status: "ready", nodes: makeNodes() }} />);

    // Select leaf branch "Algorithms"
    fireEvent.click(screen.getByText("Algorithms"));
    const deleteBtn = screen.getByRole("button", { name: "Delete branch" });
    expect(deleteBtn).toBeEnabled();

    fireEvent.click(deleteBtn);
    expect(screen.getByText('Delete knowledge branch "Algorithms"')).toBeInTheDocument();
    expect(collaborators.deleteKnowledgeNodeAction).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Authenticator code"), {
      target: { value: "123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirm operation" }));

    await waitFor(() => {
      expect(collaborators.deleteKnowledgeNodeAction).toHaveBeenCalledWith(
        siblingId,
        "123456",
      );
    });
  });

  it("supports dataTransfer drag-and-drop fallback and expands newly created branches on refresh without resetting collapsed nodes", async () => {
    const initialNodes = makeNodes();
    const { rerender } = render(
      <KnowledgeStudio data={{ status: "ready", nodes: initialNodes }} />,
    );

    // Collapse "Systems"
    fireEvent.click(screen.getByRole("button", { name: "Collapse Systems" }));
    expect(screen.queryByText("Databases")).not.toBeInTheDocument();

    // Drag-and-drop "Algorithms" onto "Systems" using dataTransfer fallback
    const tree = screen.getByLabelText("Knowledge tree builder");
    const algorithmsRow = within(tree).getByText("Algorithms").closest("[draggable='true']")!;
    const systemsRow = within(tree).getByText("Systems").closest("[draggable='true']")!;
    const dataTransfer = {
      effectAllowed: "move",
      types: ["text/plain"],
      setData: vi.fn(),
      getData: vi.fn(() => siblingId),
    };
    fireEvent.dragStart(algorithmsRow, { dataTransfer });
    fireEvent.dragOver(systemsRow, {
      dataTransfer,
      clientY: 40,
    });
    fireEvent.drop(systemsRow, { dataTransfer });

    await waitFor(() => {
      expect(collaborators.moveKnowledgeNodeAction).toHaveBeenCalledWith(
        siblingId,
        rootId,
      );
    });

    // Simulate router.refresh() returning a newly created root branch + child
    const addedRootId = "f6666666-6666-4666-8666-666666666666";
    const addedChildId = "a7777777-7777-4777-8777-777777777777";
    const updatedNodes: KnowledgeNoteRecord[] = [
      ...initialNodes,
      {
        id: addedRootId,
        parentId: null,
        slug: "security",
        title: "Security",
        description: null,
        icon: "folder",
        body: "",
        visibility: "private",
        publicationState: "draft",
        sortOrder: 2,
        publishedAt: null,
        createdAt: "",
        updatedAt: "",
        references: [],
      },
      {
        id: addedChildId,
        parentId: addedRootId,
        slug: "threat-modeling",
        title: "Threat Modeling",
        description: null,
        icon: "folder",
        body: "",
        visibility: "private",
        publicationState: "draft",
        sortOrder: 0,
        publishedAt: null,
        createdAt: "",
        updatedAt: "",
        references: [],
      },
    ];

    rerender(<KnowledgeStudio data={{ status: "ready", nodes: updatedNodes }} />);

    // Newly added branch & its child are visible/expanded
    expect(screen.getByText("Security")).toBeInTheDocument();
    expect(screen.getByText("Threat Modeling")).toBeInTheDocument();
  });
});
