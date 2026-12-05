import { beforeEach, describe, expect, it, vi } from "vitest";

const collaborators = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  requireFreshAdminMfa: vi.fn(),
  getAdminSupabaseClient: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: collaborators.revalidatePath,
}));
vi.mock("@/features/auth/server/access", () => ({
  requireAdmin: collaborators.requireAdmin,
}));
vi.mock("@/features/auth/server/fresh-mfa", () => ({
  requireFreshAdminMfa: collaborators.requireFreshAdminMfa,
}));
vi.mock("@/services/database/server", () => ({
  getAdminSupabaseClient: collaborators.getAdminSupabaseClient,
}));

import {
  deleteKnowledgeNodeAction,
  moveKnowledgeNodeAction,
  reorderKnowledgeSiblingsAction,
  saveKnowledgeNodeAction,
  setKnowledgePublicationAction,
} from "@/features/knowledge/server/actions";

const rootId = "a1111111-1111-4111-8111-111111111111";
const childId = "b2222222-2222-4222-8222-222222222222";
const grandchildId = "c3333333-3333-4333-8333-333333333333";
const otherRootId = "d4444444-4444-4444-8444-444444444444";
const createdId = "e5555555-5555-4555-8555-555555555555";

type DbResult = { data?: unknown; error?: unknown };
type DbCall = {
  table: string;
  operation: string;
  payload?: unknown;
  conditions: unknown[];
};

function createClient(responder: (call: DbCall) => DbResult) {
  const calls: DbCall[] = [];
  const from = vi.fn((table: string) => {
    const query = (operation: string, payload?: unknown) => {
      const conditions: unknown[] = [];
      const execute = (suffix = "") => {
        const call = {
          table,
          operation: `${operation}${suffix}`,
          payload,
          conditions: [...conditions],
        };
        calls.push(call);
        return responder(call);
      };
      const builder = {
        eq(col: string, val: unknown) {
          conditions.push(["eq", col, val]);
          return builder;
        },
        is(col: string, val: unknown) {
          conditions.push(["is", col, val]);
          return builder;
        },
        in(col: string, val: unknown) {
          conditions.push(["in", col, val]);
          return builder;
        },
        limit(n: number) {
          conditions.push(["limit", n]);
          return builder;
        },
        select() {
          return builder;
        },
        maybeSingle() {
          return Promise.resolve(execute("-maybeSingle"));
        },
        single() {
          return Promise.resolve(execute("-single"));
        },
        then(
          resolve: (value: DbResult) => unknown,
          reject?: (reason: unknown) => unknown,
        ) {
          return Promise.resolve(execute()).then(resolve, reject);
        },
      };
      return builder;
    };

    return {
      select: () => query("select"),
      insert: (payload: unknown) => query("insert", payload),
      update: (payload: unknown) => query("update", payload),
      delete: () => query("delete"),
    };
  });

  const rpc = vi.fn((fnName: string, args: unknown) => {
    const call = {
      table: "rpc",
      operation: fnName,
      payload: args,
      conditions: [],
    };
    calls.push(call);
    return Promise.resolve(responder(call));
  });

  return { client: { from, rpc }, calls };
}

function defaultResponder(call: DbCall): DbResult {
  if (call.table === "knowledge_notes" && call.operation === "select") {
    const hasParentEq = call.conditions.some(
      (c) => Array.isArray(c) && c[0] === "eq" && c[1] === "parent_id",
    );
    if (hasParentEq) {
      return { data: [] };
    }
    const hasParentIsNull = call.conditions.some(
      (c) => Array.isArray(c) && c[0] === "is" && c[1] === "parent_id",
    );
    if (hasParentIsNull) {
      return {
        data: [
          { id: rootId, parent_id: null },
          { id: otherRootId, parent_id: null },
        ],
      };
    }
    return {
      data: [
        { id: rootId, parent_id: null, slug: "systems" },
        { id: otherRootId, parent_id: null, slug: "algorithms" },
        { id: childId, parent_id: rootId, slug: "databases" },
        { id: grandchildId, parent_id: childId, slug: "indexing" },
      ],
    };
  }
  if (call.table === "knowledge_notes" && call.operation === "select-maybeSingle") {
    return {
      data: {
        id: grandchildId,
        slug: "indexing",
        published_at: null,
      },
    };
  }
  if (
    call.table === "rpc" &&
    call.operation === "save_knowledge_branch_with_references"
  ) {
    return { data: createdId };
  }
  if (call.table === "rpc" && call.operation === "move_knowledge_branch") {
    return { data: null };
  }
  return { data: null };
}

beforeEach(() => {
  collaborators.requireAdmin.mockReset().mockResolvedValue({
    subject: "owner-1",
    role: "owner",
    expiresAt: "",
  });
  collaborators.requireFreshAdminMfa.mockReset().mockResolvedValue({
    status: "verified",
    session: { subject: "owner-1", role: "owner", expiresAt: "" },
  });
  collaborators.getAdminSupabaseClient.mockReset();
  collaborators.revalidatePath.mockReset();
});

describe("Knowledge server actions", () => {
  it("enforces admin authorization on knowledge actions", async () => {
    collaborators.requireAdmin.mockRejectedValue(new Error("REDIRECT:/auth/sign-in"));
    await expect(
      saveKnowledgeNodeAction({
        parentId: null,
        title: "Unauthorized",
        slug: "unauthorized",
        description: null,
        icon: null,
        body: "",
        visibility: "private",
        publicationState: "draft",
        sortOrder: 0,
        references: [],
      }),
    ).rejects.toThrow("REDIRECT:/auth/sign-in");
    expect(collaborators.getAdminSupabaseClient).not.toHaveBeenCalled();
  });

  it("saves a nested branch and its references atomically via transactional RPC", async () => {
    const mock = createClient(defaultResponder);
    collaborators.getAdminSupabaseClient.mockResolvedValue({
      status: "available",
      client: mock.client,
    });

    const result = await saveKnowledgeNodeAction({
      parentId: rootId,
      title: "Query Planning",
      slug: "query-planning",
      description: "Cost-based query optimization.",
      icon: "database",
      body: "Sequential vs index scans.",
      visibility: "private",
      publicationState: "draft",
      sortOrder: 2,
      references: [
        {
          title: "PostgreSQL Planner",
          url: "https://www.postgresql.org/docs/current/planner-optimizer.html",
          resourceType: "documentation",
          sortOrder: 0,
        },
      ],
    });

    expect(result).toMatchObject({
      status: "success",
      nodeId: createdId,
      slug: "query-planning",
      message: expect.stringContaining("draft"),
    });
    expect(mock.client.rpc).toHaveBeenCalledWith(
      "save_knowledge_branch_with_references",
      expect.objectContaining({
        p_parent_id: rootId,
        p_slug: "query-planning",
        p_publication_state: "draft",
        p_references: [
          expect.objectContaining({
            title: "PostgreSQL Planner",
          }),
        ],
      }),
    );
    expect(collaborators.revalidatePath).toHaveBeenCalledWith("/knowledge");
    expect(collaborators.revalidatePath).toHaveBeenCalledWith("/admin/knowledge");
  });

  it("surfaces atomic save RPC errors without claiming partial success", async () => {
    const mock = createClient((call) =>
      call.table === "rpc"
        ? { error: { code: "23514", message: "Reference constraint failed" } }
        : defaultResponder(call),
    );
    collaborators.getAdminSupabaseClient.mockResolvedValue({
      status: "available",
      client: mock.client,
    });

    const result = await saveKnowledgeNodeAction({
      parentId: rootId,
      title: "Query Planning",
      slug: "query-planning",
      description: null,
      icon: null,
      body: "",
      visibility: "private",
      publicationState: "draft",
      sortOrder: 0,
      references: [],
    });
    expect(result.status).toBe("error");
    expect(collaborators.revalidatePath).not.toHaveBeenCalled();
  });

  it("prevents circular hierarchy when saving or moving a branch", async () => {
    const mock = createClient(defaultResponder);
    collaborators.getAdminSupabaseClient.mockResolvedValue({
      status: "available",
      client: mock.client,
    });

    const saveCycle = await saveKnowledgeNodeAction({
      id: rootId,
      parentId: grandchildId,
      title: "Systems",
      slug: "systems",
      description: null,
      icon: null,
      body: "",
      visibility: "public",
      publicationState: "published",
      sortOrder: 0,
      references: [],
    });
    expect(saveCycle.status).toBe("invalid");

    const moveCycle = await moveKnowledgeNodeAction(rootId, grandchildId);
    expect(moveCycle.status).toBe("invalid");
    expect(mock.client.rpc).not.toHaveBeenCalled();
  });

  it("validates target sibling ordering in moveKnowledgeNodeAction (valid, foreign-parent, duplicate, missing, DB error)", async () => {
    const mock = createClient(defaultResponder);
    collaborators.getAdminSupabaseClient.mockResolvedValue({
      status: "available",
      client: mock.client,
    });

    // Foreign-parent ID (otherRootId is at root, not under rootId)
    const foreign = await moveKnowledgeNodeAction(grandchildId, rootId, [
      grandchildId,
      otherRootId,
    ]);
    expect(foreign.status).toBe("invalid");
    expect(mock.client.rpc).not.toHaveBeenCalled();

    // Duplicate IDs
    const duplicate = await moveKnowledgeNodeAction(grandchildId, rootId, [
      childId,
      childId,
    ]);
    expect(duplicate.status).toBe("invalid");
    expect(mock.client.rpc).not.toHaveBeenCalled();

    // Missing sibling ID (childId is under rootId and missing from list)
    const missing = await moveKnowledgeNodeAction(grandchildId, rootId, [
      grandchildId,
    ]);
    expect(missing.status).toBe("invalid");
    expect(mock.client.rpc).not.toHaveBeenCalled();

    // Valid complete target sibling ordering
    const validMove = await moveKnowledgeNodeAction(grandchildId, rootId, [
      grandchildId,
      childId,
    ]);
    expect(validMove.status).toBe("success");
    expect(mock.client.rpc).toHaveBeenCalledWith("move_knowledge_branch", {
      p_node_id: grandchildId,
      p_new_parent_id: rootId,
      p_ordered_target_ids: [grandchildId, childId],
    });

    // Database RPC failure
    const failingMock = createClient((call) =>
      call.table === "rpc"
        ? { error: { code: "40001", message: "update failed" } }
        : defaultResponder(call),
    );
    collaborators.getAdminSupabaseClient.mockResolvedValue({
      status: "available",
      client: failingMock.client,
    });
    const failedMove = await moveKnowledgeNodeAction(grandchildId, rootId, [
      grandchildId,
      childId,
    ]);
    expect(failedMove.status).toBe("error");
  });

  it("reorders siblings atomically and toggles publication state", async () => {
    const mock = createClient(defaultResponder);
    collaborators.getAdminSupabaseClient.mockResolvedValue({
      status: "available",
      client: mock.client,
    });

    const reordered = await reorderKnowledgeSiblingsAction(null, [
      otherRootId,
      rootId,
    ]);
    expect(reordered.status).toBe("success");
    expect(mock.client.rpc).toHaveBeenCalledWith("move_knowledge_branch", {
      p_node_id: otherRootId,
      p_new_parent_id: null,
      p_ordered_target_ids: [otherRootId, rootId],
    });

    const published = await setKnowledgePublicationAction(
      grandchildId,
      "published",
      "public",
    );
    expect(published.status).toBe("success");
    expect(mock.calls).toContainEqual(
      expect.objectContaining({
        table: "knowledge_notes",
        operation: "update",
        payload: expect.objectContaining({
          publication_state: "published",
          visibility: "public",
        }),
      }),
    );
  });

  it("enforces fresh MFA on deletion and blocks unsafe deletion of parent branches with children", async () => {
    collaborators.requireFreshAdminMfa.mockResolvedValue({
      status: "invalid",
      message: "Enter a new six-digit code.",
    });
    const blockedMfa = await deleteKnowledgeNodeAction(grandchildId, "000000");
    expect(blockedMfa.status).toBe("invalid");
    expect(collaborators.getAdminSupabaseClient).not.toHaveBeenCalled();

    collaborators.requireFreshAdminMfa.mockResolvedValue({
      status: "verified",
      session: { subject: "owner-1", role: "owner", expiresAt: "" },
    });

    const parentWithChildrenMock = createClient((call) => {
      if (
        call.table === "knowledge_notes" &&
        call.operation === "select" &&
        call.conditions.some((c) => Array.isArray(c) && c[1] === "parent_id")
      ) {
        return { data: [{ id: childId }] };
      }
      return defaultResponder(call);
    });
    collaborators.getAdminSupabaseClient.mockResolvedValue({
      status: "available",
      client: parentWithChildrenMock.client,
    });

    const unsafeDelete = await deleteKnowledgeNodeAction(rootId, "123456");
    expect(unsafeDelete).toMatchObject({
      status: "error",
      message: expect.stringContaining("child branches"),
    });
    expect(
      parentWithChildrenMock.calls.some((c) => c.operation === "delete"),
    ).toBe(false);

    const leafMock = createClient(defaultResponder);
    collaborators.getAdminSupabaseClient.mockResolvedValue({
      status: "available",
      client: leafMock.client,
    });
    const leafDelete = await deleteKnowledgeNodeAction(grandchildId, "123456");
    expect(leafDelete.status).toBe("success");
    expect(leafMock.calls).toContainEqual(
      expect.objectContaining({
        table: "knowledge_notes",
        operation: "delete",
      }),
    );
  });
});
