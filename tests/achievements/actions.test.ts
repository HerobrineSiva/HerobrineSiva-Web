import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

function createClient(insertResult: QueryResult = {
  data: { id: achievementId },
  error: null,
}) {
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
        return Promise.resolve(insertResult);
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

afterEach(() => {
  vi.restoreAllMocks();
});

describe("achievement creation", () => {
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

  it("returns a field-specific message for a duplicate slug", async () => {
    const mock = createClient({
      data: null,
      error: {
        code: "23505",
        message: 'duplicate key value violates unique constraint "achievements_slug_key"',
        details: "Key (slug)=(first-achievement) already exists.",
        hint: "",
      },
    });
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getAdminSupabaseClient.mockResolvedValue({
      status: "available",
      client: mock.client,
    });

    await expect(
      saveAchievementAction({ status: "idle" }, validForm()),
    ).resolves.toMatchObject({
      status: "error",
      fieldErrors: { slug: "This slug is already in use. Choose a different slug." },
      message: "An achievement with this URL slug already exists. Choose a different slug.",
    });

    expect(errorLog).toHaveBeenCalledWith(
      "[achievements] Failed to insert achievement",
      expect.objectContaining({
        code: "23505",
        constraint: "achievements_slug_key",
        details: "Key (slug)=(first-achievement) already exists.",
      }),
    );
  });

  it("logs other insert failures but returns only a generic message", async () => {
    const mock = createClient({
      data: null,
      error: {
        code: "23514",
        message: "new row violates check constraint secret_constraint",
        details: "Sensitive database detail",
        hint: "Internal database hint",
      },
    });
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getAdminSupabaseClient.mockResolvedValue({
      status: "available",
      client: mock.client,
    });

    const result = await saveAchievementAction({ status: "idle" }, validForm());

    expect(result).toEqual({
      status: "error",
      message: "The achievement could not be created. Please try again.",
    });
    expect(JSON.stringify(result)).not.toContain("Sensitive database detail");
    expect(JSON.stringify(result)).not.toContain("secret_constraint");
    expect(errorLog).toHaveBeenCalledWith(
      "[achievements] Failed to insert achievement",
      expect.objectContaining({
        code: "23514",
        message: "new row violates check constraint secret_constraint",
        details: "Sensitive database detail",
        hint: "Internal database hint",
        constraint: "secret_constraint",
      }),
    );
  });

  it("returns validation errors without contacting Supabase", async () => {
    const form = validForm();
    form.set("slug", "Invalid Slug");

    await expect(
      saveAchievementAction({ status: "idle" }, form),
    ).resolves.toMatchObject({
      status: "invalid",
      fieldErrors: { slug: expect.any(String) },
    });

    expect(mocks.getAdminSupabaseClient).not.toHaveBeenCalled();
  });
});
