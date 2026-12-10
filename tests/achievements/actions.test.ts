import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  getAdminSupabaseClient: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/features/auth/server/access", () => ({
  requireAdmin: mocks.requireAdmin,
}));
vi.mock("@/services/database/server", () => ({
  getAdminSupabaseClient: mocks.getAdminSupabaseClient,
}));

import { saveAchievementAction } from "@/features/achievements/server/actions";

const achievementId = "a1111111-1111-4111-8111-111111111111";

type QueryResult = { data: unknown; error: unknown };
type DatabaseCall = {
  table: string;
  operation: "insert" | "select";
  payload?: unknown;
};

function createClient() {
  const calls: DatabaseCall[] = [];
  const from = vi.fn((table: string) => {
    let operation: DatabaseCall["operation"] = "select";
    let payload: unknown;
    const builder = {
      eq() {
        return builder;
      },
      insert(value: unknown) {
        operation = "insert";
        payload = value;
        calls.push({ table, operation, payload });
        return builder;
      },
      select() {
        return builder;
      },
      single() {
        return Promise.resolve({
          data: { id: achievementId },
          error: null,
        });
      },
      then(
        resolve: (value: QueryResult) => unknown,
        reject?: (reason: unknown) => unknown,
      ) {
        return Promise.resolve({ data: [], error: null }).then(resolve, reject);
      },
    };

    return {
      insert: builder.insert,
      select(columns: string) {
        operation = "select";
        payload = columns;
        return builder;
      },
    };
  });

  return { client: { from }, calls };
}

function validForm() {
  const form = new FormData();
  form.set("slug", "first-achievement");
  form.set("title", "First Achievement");
  form.set("short_description", "A saved achievement.");
  form.set("full_description", "Details about the saved achievement.");
  form.set("category", "Learning");
  form.set("importance", "Notable");
  form.set("rarity", "Common");
  form.set("verification", "draft");
  form.set("visibility", "private");
  form.set("publication_state", "draft");
  return form;
}

beforeEach(() => {
  mocks.requireAdmin.mockReset().mockResolvedValue({
    subject: "owner-id",
    role: "owner",
  });
  mocks.getAdminSupabaseClient.mockReset();
  mocks.revalidatePath.mockReset();
});

describe("achievement dashboard-count invalidation", () => {
  it("saves the record to achievements and invalidates the dashboard", async () => {
    const mock = createClient();
    mocks.getAdminSupabaseClient.mockResolvedValue({
      status: "available",
      client: mock.client,
    });

    await expect(
      saveAchievementAction({ status: "idle" }, validForm()),
    ).resolves.toMatchObject({ status: "success" });

    expect(mock.calls).toContainEqual(
      expect.objectContaining({
        table: "achievements",
        operation: "insert",
        payload: expect.objectContaining({
          slug: "first-achievement",
          visibility: "private",
          publication_state: "draft",
        }),
      }),
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin");
  });
});
