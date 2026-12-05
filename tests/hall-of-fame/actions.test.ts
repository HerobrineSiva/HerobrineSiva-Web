import { beforeEach, describe, expect, it, vi } from "vitest";

const collaborators = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  getAdminSupabaseClient: vi.fn(),
  uploadMedia: vi.fn(),
  deleteMediaFile: vi.fn(),
  revalidatePath: vi.fn(),
  getPublicHallOfFameFeed: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: collaborators.revalidatePath }));
vi.mock("@/features/auth/server/access", () => ({
  requireAdmin: collaborators.requireAdmin,
}));
vi.mock("@/services/database/server", () => ({
  getAdminSupabaseClient: collaborators.getAdminSupabaseClient,
}));
vi.mock("@/services/storage/server", () => ({
  MAX_FILE_SIZE: 10 * 1024 * 1024,
  uploadMedia: collaborators.uploadMedia,
  deleteMediaFile: collaborators.deleteMediaFile,
}));
vi.mock("@/features/hall-of-fame/server/public-repository", () => ({
  getPublicHallOfFameFeed: collaborators.getPublicHallOfFameFeed,
}));

import {
  deleteHallOfFamePostAction,
  loadOlderHallOfFameAction,
  saveHallOfFamePostAction,
  setHallOfFamePublicationAction,
} from "@/features/hall-of-fame/server/actions";

const postId = "a1111111-1111-4111-8111-111111111111";

type QueryCall = {
  table: string;
  operation: string;
  payload?: unknown;
  conditions: unknown[];
};

function createClient(rpcResponder: (name: string, args: unknown) => unknown = () => ({
  data: null,
  error: null,
})) {
  const calls: QueryCall[] = [];
  const rpc = vi.fn((name: string, args: unknown) =>
    Promise.resolve(rpcResponder(name, args)),
  );
  const from = vi.fn((table: string) => {
    let operation = "select";
    let payload: unknown;
    const conditions: unknown[] = [];
    const respond = () => {
      calls.push({ table, operation, payload, conditions: [...conditions] });
      return Promise.resolve({ data: { id: postId }, error: null });
    };
    const builder = {
      select() {
        return builder;
      },
      maybeSingle: respond,
      delete() {
        operation = "delete";
        return builder;
      },
      update(values: unknown) {
        operation = "update";
        payload = values;
        return builder;
      },
      eq(column: string, value: unknown) {
        conditions.push([column, value]);
        return builder;
      },
      then(resolve: (result: unknown) => unknown, reject?: (error: unknown) => unknown) {
        return respond().then(resolve, reject);
      },
    };
    return builder;
  });
  return { client: { from, rpc }, calls, rpc };
}

function setAdminClient(client: ReturnType<typeof createClient>) {
  collaborators.getAdminSupabaseClient.mockResolvedValue({
    status: "available",
    client: client.client,
  });
}

function postForm(overrides: {
  title?: string;
  body?: string;
  state?: string;
  id?: string;
} = {}) {
  const form = new FormData();
  form.set("id", overrides.id ?? "");
  form.set("title", overrides.title ?? "A day to remember");
  form.set("body", overrides.body ?? "A story from the journey.");
  form.set("publicationState", overrides.state ?? "draft");
  return form;
}

beforeEach(() => {
  collaborators.requireAdmin.mockReset().mockResolvedValue({
    subject: "owner-id",
    role: "owner",
  });
  collaborators.getAdminSupabaseClient.mockReset();
  collaborators.uploadMedia.mockReset();
  collaborators.deleteMediaFile.mockReset();
  collaborators.revalidatePath.mockReset();
  collaborators.getPublicHallOfFameFeed.mockReset();
});

describe("Hall of Fame server actions", () => {
  it("rejects non-owner management before touching the database", async () => {
    collaborators.requireAdmin.mockResolvedValueOnce({
      subject: "admin-id",
      role: "admin",
    });

    await expect(
      saveHallOfFamePostAction(null, postForm()),
    ).resolves.toMatchObject({ status: "forbidden" });
    expect(collaborators.getAdminSupabaseClient).not.toHaveBeenCalled();
  });

  it("saves a draft through the owner-only transactional RPC", async () => {
    const mock = createClient(() => ({ data: postId, error: null }));
    setAdminClient(mock);

    await expect(
      saveHallOfFamePostAction(null, postForm()),
    ).resolves.toMatchObject({ status: "success", postId });
    expect(mock.rpc).toHaveBeenCalledWith(
      "save_hall_of_fame_post",
      expect.objectContaining({
        p_id: null,
        p_publication_state: "draft",
        p_body: "A story from the journey.",
        p_media_ids: [],
      }),
    );
    expect(collaborators.revalidatePath).toHaveBeenCalledWith("/hall-of-fame");
  });

  it("rejects unsupported and oversized photos before uploading", async () => {
    const mock = createClient();
    setAdminClient(mock);
    const pdfForm = postForm();
    pdfForm.set("photos", new File(["%PDF-"], "document.pdf", { type: "application/pdf" }));

    await expect(
      saveHallOfFamePostAction(null, pdfForm),
    ).resolves.toMatchObject({ status: "invalid" });
    expect(collaborators.uploadMedia).not.toHaveBeenCalled();

    const largeForm = postForm();
    largeForm.set(
      "photos",
      new File([new Uint8Array(10 * 1024 * 1024 + 1)], "large.png", {
        type: "image/png",
      }),
    );
    await expect(
      saveHallOfFamePostAction(null, largeForm),
    ).resolves.toMatchObject({ status: "invalid" });
    expect(collaborators.uploadMedia).not.toHaveBeenCalled();

    const emptyForm = postForm();
    emptyForm.set("photos", new File([], "empty.png", { type: "image/png" }));
    await expect(
      saveHallOfFamePostAction(null, emptyForm),
    ).resolves.toMatchObject({
      status: "invalid",
      message: expect.stringContaining("empty"),
      fieldErrors: { photos: expect.any(String) },
    });
    expect(collaborators.uploadMedia).not.toHaveBeenCalled();
  });

  it("requires a photograph to publish a story", async () => {
    const mock = createClient();
    setAdminClient(mock);
    await expect(
      saveHallOfFamePostAction(null, postForm({ state: "published" })),
    ).resolves.toMatchObject({
      status: "invalid",
      fieldErrors: { photos: expect.stringContaining("at least one") },
    });
    expect(mock.rpc).not.toHaveBeenCalled();
  });

  it("publishes and unpublishes using a validated state transition", async () => {
    const mock = createClient(() => ({ data: null, error: null }));
    setAdminClient(mock);

    await expect(
      setHallOfFamePublicationAction(postId, "published"),
    ).resolves.toMatchObject({ status: "success" });
    expect(mock.rpc).toHaveBeenCalledWith(
      "set_hall_of_fame_post_state",
      { p_post_id: postId, p_publication_state: "published" },
    );

    await expect(
      setHallOfFamePublicationAction(postId, "draft"),
    ).resolves.toMatchObject({ status: "success" });
    expect(mock.rpc).toHaveBeenLastCalledWith(
      "set_hall_of_fame_post_state",
      { p_post_id: postId, p_publication_state: "draft" },
    );
  });

  it("requires explicit delete confirmation", async () => {
    const mock = createClient();
    setAdminClient(mock);

    await expect(
      deleteHallOfFamePostAction(postId, "no"),
    ).resolves.toMatchObject({ status: "invalid" });
    expect(mock.calls).toHaveLength(0);

    await expect(
      deleteHallOfFamePostAction(postId, "DELETE"),
    ).resolves.toMatchObject({ status: "success" });
    expect(mock.calls).toContainEqual(
      expect.objectContaining({ table: "hall_of_fame_posts", operation: "delete" }),
    );
  });

  it("loads older showcase entries with cursor validation", async () => {
    await expect(
      loadOlderHallOfFameAction({ id: "invalid", publishedAt: "2026-12-05T10:00:00Z" }),
    ).resolves.toMatchObject({ status: "error" });
    expect(collaborators.getPublicHallOfFameFeed).not.toHaveBeenCalled();

    collaborators.getPublicHallOfFameFeed.mockResolvedValueOnce({
      status: "ready",
      posts: [],
      hasMore: false,
      nextCursor: null,
    });
    await expect(
      loadOlderHallOfFameAction({ id: postId, publishedAt: "2026-12-05T10:00:00Z" }),
    ).resolves.toEqual({
      status: "success",
      posts: [],
      hasMore: false,
      nextCursor: null,
    });
  });
});
