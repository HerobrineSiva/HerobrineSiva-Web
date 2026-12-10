import { beforeEach, describe, expect, it, vi } from "vitest";

const collaborators = vi.hoisted(() => ({
  requireFreshAdminMfa: vi.fn(),
  getAdminSupabaseClient: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: collaborators.revalidatePath }));
vi.mock("@/features/auth/server/fresh-mfa", () => ({
  requireFreshAdminMfa: collaborators.requireFreshAdminMfa,
}));
vi.mock("@/services/database/server", () => ({
  getAdminSupabaseClient: collaborators.getAdminSupabaseClient,
}));

import { saveSkillAction } from "@/features/skills/server/actions";

const skillId = "a1111111-1111-4111-8111-111111111111";
const otherSkillId = "b2222222-2222-4222-8222-222222222222";
const achievementId = "c3333333-3333-4333-8333-333333333333";
const projectId = "d4444444-4444-4444-8444-444444444444";

type Result = { data?: unknown; error?: unknown };
type Call = {
  table: string;
  operation: string;
  payload?: unknown;
  conditions: readonly unknown[];
};
type Responder = (call: Call) => Result;

function result(data: unknown = null, error: unknown = null): Result {
  return { data, error };
}

function createClient(responder: Responder = defaultResponse) {
  const calls: Call[] = [];
  const respond = (
    table: string,
    operation: string,
    payload?: unknown,
    conditions: unknown[] = [],
  ) => {
    const call = { table, operation, payload, conditions };
    calls.push(call);
    return responder(call);
  };

  const query = (
    table: string,
    operation: string,
    payload?: unknown,
    conditions: unknown[] = [],
  ) => {
    const current = {
      operation,
      payload,
      conditions,
    };
    const builder = {
      eq(column: string, value: unknown) {
        current.conditions.push([column, value]);
        return builder;
      },
      in(column: string, values: unknown[]) {
        current.conditions.push([column, values]);
        return Promise.resolve(
          respond(table, `${current.operation}-in`, values, current.conditions),
        );
      },
      maybeSingle() {
        return Promise.resolve(
          respond(
            table,
            `${current.operation}-maybeSingle`,
            current.payload,
            current.conditions,
          ),
        );
      },
      select() {
        return builder;
      },
      single() {
        return Promise.resolve(
          respond(
            table,
            `${current.operation}-single`,
            current.payload,
            current.conditions,
          ),
        );
      },
      then(
        resolve: (value: Result) => unknown,
        reject?: (reason: unknown) => unknown,
      ) {
        return Promise.resolve(
          respond(table, current.operation, current.payload, current.conditions),
        ).then(resolve, reject);
      },
    };
    return builder;
  };

  const from = vi.fn((table: string) => ({
    select: (columns: string) => query(table, "select", columns),
    insert: (payload: unknown) => query(table, "insert", payload),
    update: (payload: unknown) => query(table, "update", payload),
    delete: () => query(table, "delete"),
  }));
  return { client: { from }, calls, from };
}

function defaultResponse(call: Call): Result {
  if (call.operation === "select-in") {
    const ids = call.payload as string[];
    return result(ids.map((id) => ({ id })));
  }
  if (call.operation === "select-maybeSingle" && call.table === "skills") {
    return result({
      slug: "old-skill",
      publication_state: "published",
      published_at: "2026-01-02T03:04:05.000Z",
    });
  }
  if (call.operation === "insert-single" && call.table === "skills") {
    return result({ id: skillId });
  }
  if (call.operation === "select") return result([]);
  return result();
}

function setAvailable(client: ReturnType<typeof createClient>["client"]) {
  collaborators.getAdminSupabaseClient.mockResolvedValue({
    status: "available",
    client,
  });
}

function validForm(overrides: Record<string, string> = {}) {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    mfa_code: "123456",
    slug: "new-skill",
    title: "New Skill",
    short_description: "A short description.",
    full_description: "A detailed description.",
    category: "Custom category",
    level: "learning",
    importance: "notable",
    verification: "verified",
    visibility: "public",
    publication_state: "published",
    sort_order: "1",
    ...overrides,
  })) {
    form.set(key, value);
  }
  return form;
}

beforeEach(() => {
  collaborators.requireFreshAdminMfa.mockReset();
  collaborators.getAdminSupabaseClient.mockReset();
  collaborators.revalidatePath.mockReset();
  collaborators.requireFreshAdminMfa.mockResolvedValue({
    status: "verified",
    session: { subject: "admin", role: "owner", expiresAt: "" },
  });
});

describe("Skills admin server action", () => {
  it("authorizes, creates a skill, synchronizes relationships, and revalidates pages", async () => {
    const mock = createClient();
    setAvailable(mock.client);
    const form = validForm();
    form.append("achievement_ids", achievementId);
    form.append("project_ids", projectId);
    form.append(
      "skill_relationships",
      JSON.stringify({
        related_skill_id: otherSkillId,
        relationship_type: "used-with",
      }),
    );

    await expect(saveSkillAction({ status: "idle" }, form)).resolves.toEqual({
      status: "success",
      message: "Skill created.",
    });

    expect(collaborators.requireFreshAdminMfa).toHaveBeenCalledWith(
      ["123456"],
      "/admin/skills",
    );
    expect(collaborators.requireFreshAdminMfa.mock.invocationCallOrder[0]).toBeLessThan(
      collaborators.getAdminSupabaseClient.mock.invocationCallOrder[0],
    );
    expect(mock.calls).toContainEqual(
      expect.objectContaining({
        table: "skills",
        operation: "insert-single",
        payload: expect.objectContaining({
          slug: "new-skill",
          verification: "verified",
          publication_state: "published",
          published_at: expect.any(String),
        }),
      }),
    );
    expect(mock.calls).toContainEqual(
      expect.objectContaining({
        table: "achievement_skills",
        operation: "insert",
        payload: [{ skill_id: skillId, achievement_id: achievementId }],
      }),
    );
    expect(mock.calls).toContainEqual(
      expect.objectContaining({
        table: "project_skills",
        operation: "insert",
        payload: [{ skill_id: skillId, project_id: projectId }],
      }),
    );
    expect(mock.calls).toContainEqual(
      expect.objectContaining({
        table: "skill_relationships",
        operation: "insert",
        payload: {
          skill_id: skillId,
          related_skill_id: otherSkillId,
          relationship_type: "used-with",
        },
      }),
    );
    expect(collaborators.revalidatePath).toHaveBeenCalledWith("/admin/skills");
    expect(collaborators.revalidatePath).toHaveBeenCalledWith("/admin");
    expect(collaborators.revalidatePath).toHaveBeenCalledWith("/skills/new-skill");
  });

  it("updates publication metadata and applies relationship additions and removals", async () => {
    const mock = createClient((call) => {
      if (call.table === "achievement_skills" && call.operation === "select") {
        return result([{ achievement_id: achievementId }]);
      }
      if (call.table === "skill_relationships" && call.operation === "select") {
        return result([
          { related_skill_id: otherSkillId, relationship_type: "used-with" },
          { related_skill_id: projectId, relationship_type: "replaced-by" },
        ]);
      }
      return defaultResponse(call);
    });
    setAvailable(mock.client);
    const form = validForm({ id: skillId, slug: "renamed-skill" });
    form.append("achievement_ids", achievementId);
    form.append(
      "skill_relationships",
      JSON.stringify({
        related_skill_id: otherSkillId,
        relationship_type: "used-with",
      }),
    );
    form.append(
      "skill_relationships",
      JSON.stringify({
        related_skill_id: projectId,
        relationship_type: "depends-on",
      }),
    );

    await expect(saveSkillAction({ status: "idle" }, form)).resolves.toEqual({
      status: "success",
      message: "Skill updated.",
    });

    expect(mock.calls).toContainEqual(
      expect.objectContaining({
        table: "skills",
        operation: "update",
        payload: expect.objectContaining({
          slug: "renamed-skill",
          published_at: "2026-01-02T03:04:05.000Z",
        }),
      }),
    );
    expect(
      mock.calls.filter(
        (call) =>
          call.table === "achievement_skills" && call.operation === "insert",
      ),
    ).toHaveLength(0);
    expect(mock.calls).toContainEqual(
      expect.objectContaining({
        table: "skill_relationships",
        operation: "insert",
        payload: {
          skill_id: skillId,
          related_skill_id: projectId,
          relationship_type: "depends-on",
        },
      }),
    );
    expect(mock.calls).toContainEqual(
      expect.objectContaining({
        table: "skill_relationships",
        operation: "delete",
        conditions: expect.arrayContaining([
          ["skill_id", skillId],
          ["related_skill_id", projectId],
          ["relationship_type", "replaced-by"],
        ]),
      }),
    );
    expect(collaborators.revalidatePath).toHaveBeenCalledWith("/skills/old-skill");
    expect(collaborators.revalidatePath).toHaveBeenCalledWith("/skills/renamed-skill");
  });

  it("validates publication rules before touching the database", async () => {
    const mock = createClient();
    setAvailable(mock.client);
    await expect(
      saveSkillAction(
        { status: "idle" },
        validForm({ verification: "pending_verification" }),
      ),
    ).resolves.toMatchObject({ status: "invalid" });
    expect(mock.from).not.toHaveBeenCalled();
  });

  it("verifies selected records and reports unavailable or unverifiable links accurately", async () => {
    const unavailableTarget = createClient((call) =>
      call.table === "projects" && call.operation === "select-in"
        ? result([])
        : defaultResponse(call),
    );
    setAvailable(unavailableTarget.client);
    const missingProject = validForm();
    missingProject.append("project_ids", projectId);
    await expect(
      saveSkillAction({ status: "idle" }, missingProject),
    ).resolves.toMatchObject({
      status: "invalid",
      fieldErrors: { project_ids: expect.stringContaining("unavailable") },
    });
    expect(
      unavailableTarget.calls.some(
        (call) => call.table === "skills" && call.operation === "insert-single",
      ),
    ).toBe(false);

    const failedCheck = createClient((call) =>
      call.table === "projects" && call.operation === "select-in"
        ? result(null, { message: "query denied" })
        : defaultResponse(call),
    );
    setAvailable(failedCheck.client);
    await expect(
      saveSkillAction({ status: "idle" }, missingProject),
    ).resolves.toMatchObject({
      status: "error",
      fieldErrors: { project_ids: expect.stringContaining("could not be validated") },
    });
  });

  it("does not mistake multiple relationship types for duplicate target skills", async () => {
    const mock = createClient();
    setAvailable(mock.client);
    const form = validForm();
    form.append(
      "skill_relationships",
      JSON.stringify({
        related_skill_id: otherSkillId,
        relationship_type: "used-with",
      }),
    );
    form.append(
      "skill_relationships",
      JSON.stringify({
        related_skill_id: otherSkillId,
        relationship_type: "contrasts-with",
      }),
    );

    await expect(saveSkillAction({ status: "idle" }, form)).resolves.toMatchObject({
      status: "success",
    });
    const skillTargetCheck = mock.calls.find(
      (call) =>
        call.table === "skills" &&
        call.operation === "select-in" &&
        (call.payload as string[]).includes(otherSkillId),
    );
    expect(skillTargetCheck?.payload).toEqual([otherSkillId]);
    expect(
      mock.calls.filter(
        (call) =>
          call.table === "skill_relationships" && call.operation === "insert",
      ),
    ).toHaveLength(2);
  });

  it("reports relationship errors without claiming synchronization succeeded", async () => {
    const mock = createClient((call) => {
      if (
        call.table === "skill_relationships" &&
        call.operation === "insert"
      ) {
        return result(null, { message: "denied" });
      }
      return defaultResponse(call);
    });
    setAvailable(mock.client);
    const form = validForm();
    form.append(
      "skill_relationships",
      JSON.stringify({
        related_skill_id: otherSkillId,
        relationship_type: "used-with",
      }),
    );

    await expect(saveSkillAction({ status: "idle" }, form)).resolves.toMatchObject({
      status: "error",
      message: expect.stringContaining("relationship"),
    });
    expect(collaborators.revalidatePath).toHaveBeenCalledWith("/admin/skills");
  });

  it("rejects unauthorized actions before database access", async () => {
    const mock = createClient();
    setAvailable(mock.client);
    collaborators.requireFreshAdminMfa.mockRejectedValue(new Error("denied"));

    await expect(
      saveSkillAction({ status: "idle" }, validForm()),
    ).rejects.toThrow("denied");
    expect(mock.from).not.toHaveBeenCalled();
    expect(collaborators.getAdminSupabaseClient).not.toHaveBeenCalled();
  });

  it.each([
    ["invalid code", { status: "invalid", message: "Invalid code." }],
    ["missing factor", { status: "unavailable", message: "No verified TOTP." }],
    ["failed challenge", { status: "error", message: "Challenge failed." }],
  ])("does not mutate when fresh MFA reports %s", async (_reason, failure) => {
    const mock = createClient();
    setAvailable(mock.client);
    collaborators.requireFreshAdminMfa.mockResolvedValue(failure);

    await expect(
      saveSkillAction({ status: "idle" }, validForm()),
    ).resolves.toMatchObject({ status: failure.status, message: failure.message });
    expect(mock.from).not.toHaveBeenCalled();
  });
});
