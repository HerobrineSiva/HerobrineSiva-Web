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
  createSocialLinkAction,
  deleteSocialLinkAction,
  initializeOwnerProfileAction,
  updateSocialLinkAction,
} from "@/features/socials/server/actions";

const linkId = "a1111111-1111-4111-8111-111111111111";
const profileId = "b2222222-2222-4222-8222-222222222222";

type DbResult = { data?: unknown; error?: unknown };
type DbCall = {
  table: string;
  operation: string;
  payload?: unknown;
  columns?: string;
  conditions: readonly unknown[];
};
type Responder = (call: DbCall) => DbResult;

function createClient(responder: Responder = defaultResponse) {
  const calls: DbCall[] = [];
  const from = vi.fn((table: string) => {
    const query = (
      operation: string,
      payload?: unknown,
      columns?: string,
    ) => {
      const current = {
        operation,
        payload,
        columns,
        conditions: [] as unknown[],
      };
      const execute = (suffix = "") => {
        const call = {
          table,
          operation: `${current.operation}${suffix}`,
          payload: current.payload,
          columns: current.columns,
          conditions: [...current.conditions],
        };
        calls.push(call);
        return responder(call);
      };
      const builder = {
        eq(column: string, value: unknown) {
          current.conditions.push([column, value]);
          return builder;
        },
        order(column: string, options: unknown) {
          current.conditions.push(["order", column, options]);
          return builder;
        },
        limit(value: number) {
          current.conditions.push(["limit", value]);
          return builder;
        },
        select(value: string) {
          current.columns = value;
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
      select: (columns: string) => query("select", undefined, columns),
      insert: (payload: unknown) => query("insert", payload),
      update: (payload: unknown) => query("update", payload),
      delete: () => query("delete"),
    };
  });
  const rpc = vi.fn((functionName: string) => {
    const call = {
      table: "rpc",
      operation: functionName,
      conditions: [],
    };
    calls.push(call);
    return Promise.resolve(responder(call));
  });
  return { client: { from, rpc }, calls };
}

function defaultResponse(call: DbCall): DbResult {
  if (call.table === "profile_owners") {
    return { data: { profile_id: profileId } };
  }
  if (call.table === "profiles") {
    return {
      data: {
        id: profileId,
        slug: "herobrinesiva",
        display_name: "HerobrineSiva",
      },
    };
  }
  if (call.table === "rpc") return { data: profileId };
  if (
    call.table === "identity_links" &&
    call.operation === "select-maybeSingle" &&
    call.columns === "sort_order"
  ) {
    return { data: { sort_order: 4 } };
  }
  if (
    call.table === "identity_links" &&
    call.operation === "select-maybeSingle" &&
    call.columns === "url"
  ) {
    return { data: { url: "https://github.com/original" } };
  }
  if (
    call.table === "identity_links" &&
    call.operation === "insert-single"
  ) {
    return { data: { id: linkId } };
  }
  if (
    call.table === "identity_links" &&
    (call.operation === "update-maybeSingle" ||
      call.operation === "delete-maybeSingle")
  ) {
    return { data: { id: linkId } };
  }
  return { data: null };
}

function setAvailable(client: ReturnType<typeof createClient>["client"]) {
  collaborators.getAdminSupabaseClient.mockResolvedValue({
    status: "available",
    client,
  });
}

function validForm(overrides: Record<string, string> = {}) {
  const formData = new FormData();
  for (const [key, value] of Object.entries({
    title: "Developer profile",
    url: "https://github.com/example",
    visibility: "public",
    ...overrides,
  })) {
    formData.set(key, value);
  }
  return formData;
}

beforeEach(() => {
  collaborators.requireAdmin.mockReset().mockResolvedValue({
    subject: "admin",
    role: "owner",
    expiresAt: "",
  });
  collaborators.requireFreshAdminMfa.mockReset().mockResolvedValue({
    status: "verified",
    session: { subject: "admin", role: "owner", expiresAt: "" },
  });
  collaborators.getAdminSupabaseClient.mockReset();
  collaborators.revalidatePath.mockReset();
});

describe("Social Links server actions", () => {
  it("initializes the owner profile through the authenticated transactional RPC after fresh MFA", async () => {
    const mock = createClient();
    setAvailable(mock.client);

    await expect(initializeOwnerProfileAction("123456")).resolves.toEqual({
      status: "success",
      message: "The existing public profile is connected to the owner account.",
    });

    expect(collaborators.requireFreshAdminMfa).toHaveBeenCalledWith(
      ["123456"],
      "/admin/socials",
    );
    expect(mock.client.rpc).toHaveBeenCalledWith("initialize_owner_profile");
    expect(collaborators.revalidatePath).toHaveBeenCalledWith("/profile");
  });

  it("does not initialize the owner profile without successful fresh MFA", async () => {
    collaborators.requireFreshAdminMfa.mockResolvedValue({
      status: "invalid",
      message: "Fresh MFA was not confirmed.",
    });
    const mock = createClient();
    setAvailable(mock.client);

    await expect(initializeOwnerProfileAction("000000")).resolves.toMatchObject({
      status: "invalid",
    });

    expect(collaborators.getAdminSupabaseClient).not.toHaveBeenCalled();
    expect(mock.client.rpc).not.toHaveBeenCalled();
  });

  it("does not initialize the owner profile for an admin who is not the owner", async () => {
    collaborators.requireFreshAdminMfa.mockResolvedValue({
      status: "verified",
      session: { subject: "admin", role: "admin", expiresAt: "" },
    });
    const mock = createClient();
    setAvailable(mock.client);

    await expect(initializeOwnerProfileAction("123456")).resolves.toMatchObject({
      status: "error",
    });

    expect(collaborators.getAdminSupabaseClient).not.toHaveBeenCalled();
    expect(mock.client.rpc).not.toHaveBeenCalled();
  });

  it("reports an unapplied initializer migration without claiming success", async () => {
    const mock = createClient((call) =>
      call.table === "rpc"
        ? { data: null, error: { code: "PGRST202" } }
        : defaultResponse(call),
    );
    setAvailable(mock.client);

    await expect(initializeOwnerProfileAction("123456")).resolves.toMatchObject({
      status: "error",
      message: expect.stringContaining("not installed yet"),
    });
    expect(collaborators.revalidatePath).not.toHaveBeenCalled();
  });

  it("adds a link with normal admin authorization and the next sort order", async () => {
    const mock = createClient();
    setAvailable(mock.client);

    await expect(createSocialLinkAction(validForm())).resolves.toEqual({
      status: "success",
      message: "Social link added.",
    });

    expect(collaborators.requireAdmin).toHaveBeenCalledWith("/admin/socials");
    expect(collaborators.requireFreshAdminMfa).not.toHaveBeenCalled();
    expect(mock.calls).toContainEqual(
      expect.objectContaining({
        table: "identity_links",
        operation: "insert-single",
        payload: {
          profile_id: profileId,
          label: "Developer profile",
          platform: "github.com",
          url: "https://github.com/example",
          visibility: "public",
          sort_order: 5,
        },
      }),
    );
    expect(collaborators.revalidatePath).toHaveBeenCalledWith("/profile");
  });

  it("rejects invalid URLs before attempting a database mutation", async () => {
    const mock = createClient();
    setAvailable(mock.client);
    await expect(
      createSocialLinkAction(
        validForm({ url: "https://user:secret@example.com" }),
      ),
    ).resolves.toMatchObject({
      status: "invalid",
      fieldErrors: { url: expect.any(String) },
    });
    expect(
      mock.calls.some((call) => call.operation.startsWith("insert")),
    ).toBe(false);
  });

  it("does not add links when the authenticated owner has no profile association", async () => {
    const mock = createClient((call) =>
      call.table === "profile_owners"
        ? { data: null }
        : defaultResponse(call),
    );
    setAvailable(mock.client);

    await expect(createSocialLinkAction(validForm())).resolves.toMatchObject({
      status: "error",
      message: expect.stringContaining("profile record was not found"),
    });

    expect(
      mock.calls.some(
        (call) =>
          call.table === "identity_links" &&
          call.operation.startsWith("insert"),
      ),
    ).toBe(false);
  });

  it("performs an edit only after fresh MFA and preserves sort order", async () => {
    const mock = createClient();
    setAvailable(mock.client);
    const formData = validForm({
      url: "https://gitlab.com/example",
      visibility: "unlisted",
    });
    formData.set("mfa_code", "123456");

    await expect(updateSocialLinkAction(linkId, formData)).resolves.toEqual({
      status: "success",
      message: "Social link updated.",
    });

    expect(collaborators.requireFreshAdminMfa).toHaveBeenCalledWith(
      ["123456"],
      "/admin/socials",
    );
    expect(
      collaborators.requireFreshAdminMfa.mock.invocationCallOrder[0],
    ).toBeLessThan(collaborators.getAdminSupabaseClient.mock.invocationCallOrder[0]);
    expect(mock.calls).toContainEqual(
      expect.objectContaining({
        table: "identity_links",
        operation: "update-maybeSingle",
        payload: expect.objectContaining({
          label: "Developer profile",
          url: "https://gitlab.com/example",
          visibility: "unlisted",
          platform: "gitlab.com",
        }),
      }),
    );
    const updateCall = mock.calls.find((call) => call.operation === "update-maybeSingle");
    expect(updateCall?.payload).not.toHaveProperty("sort_order");
  });

  it("deletes only after a fresh MFA challenge", async () => {
    const mock = createClient();
    setAvailable(mock.client);

    await expect(deleteSocialLinkAction(linkId, "123456")).resolves.toEqual({
      status: "success",
      message: "Social link deleted.",
    });

    expect(collaborators.requireFreshAdminMfa).toHaveBeenCalledWith(
      ["123456"],
      "/admin/socials",
    );
    expect(
      collaborators.requireFreshAdminMfa.mock.invocationCallOrder[0],
    ).toBeLessThan(collaborators.getAdminSupabaseClient.mock.invocationCallOrder[0]);
    expect(mock.calls).toContainEqual(
      expect.objectContaining({
        table: "identity_links",
        operation: "delete-maybeSingle",
        conditions: expect.arrayContaining([
          ["id", linkId],
          ["profile_id", profileId],
        ]),
      }),
    );
  });

  it.each(["invalid", "unavailable", "error"] as const)(
    "prevents edit and delete mutations when fresh MFA is %s",
    async (status) => {
      collaborators.requireFreshAdminMfa.mockResolvedValue({
        status,
        message: "Fresh MFA was not confirmed.",
      });
      const mock = createClient();
      setAvailable(mock.client);

      const editForm = validForm();
      editForm.set("mfa_code", "123456");
      await expect(updateSocialLinkAction(linkId, editForm)).resolves.toMatchObject({
        status,
      });
      await expect(deleteSocialLinkAction(linkId, "123456")).resolves.toMatchObject({
        status,
      });

      expect(collaborators.getAdminSupabaseClient).not.toHaveBeenCalled();
      expect(mock.calls).toHaveLength(0);
    },
  );
});
