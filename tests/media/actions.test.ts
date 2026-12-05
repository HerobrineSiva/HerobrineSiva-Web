import { beforeEach, describe, expect, it, vi } from "vitest";

const collaborators = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  getAdminSupabaseClient: vi.fn(),
  uploadMedia: vi.fn(),
  deleteMediaFile: vi.fn(),
  createAdminSignedUrl: vi.fn(),
  revalidatePath: vi.fn(),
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
  STORAGE_BUCKET: "archive-private",
  uploadMedia: collaborators.uploadMedia,
  deleteMediaFile: collaborators.deleteMediaFile,
  createAdminSignedUrl: collaborators.createAdminSignedUrl,
}));

import {
  createMediaPreviewAction,
  deleteMediaAction,
  updateMediaMetadataAction,
  uploadMediaAction,
} from "@/features/media/server/actions";

const mediaId = "a1111111-1111-4111-8111-111111111111";

type QueryCall = {
  table: string;
  operation: string;
  payload?: unknown;
  conditions: unknown[];
};
type QueryResult = { data?: unknown; error?: unknown };
type Responder = (call: QueryCall) => QueryResult;

function createClient(responder: Responder = defaultResponse) {
  const calls: QueryCall[] = [];
  const from = vi.fn((table: string) => {
    let operation = "select";
    let payload: unknown;
    const conditions: unknown[] = [];
    const respond = () => {
      const call = { table, operation, payload, conditions: [...conditions] };
      calls.push(call);
      return Promise.resolve(responder(call));
    };
    const builder = {
      eq(column: string, value: unknown) {
        conditions.push([column, value]);
        return builder;
      },
      select(columns?: string) {
        if (columns && operation === "select") payload = columns;
        return builder;
      },
      update(values: unknown) {
        operation = "update";
        payload = values;
        return builder;
      },
      maybeSingle: respond,
      then(resolve: (result: QueryResult) => unknown, reject?: (error: unknown) => unknown) {
        return respond().then(resolve, reject);
      },
    };
    return builder;
  });
  return { client: { from }, calls, from };
}

function defaultResponse(call: QueryCall): QueryResult {
  if (call.operation === "select" && call.table === "media") {
    return {
      data: { storage_bucket: "archive-private", storage_path: "general/2026/file.png" },
      error: null,
    };
  }
  if (call.operation === "update") return { data: { id: mediaId }, error: null };
  return { data: [], error: null };
}

function setAvailable(mock: ReturnType<typeof createClient>) {
  collaborators.getAdminSupabaseClient.mockResolvedValue({
    status: "available",
    client: mock.client,
  });
}

function metadataForm(overrides: Record<string, string> = {}) {
  const form = new FormData();
  form.set("id", mediaId);
  form.set("alt_text", "A descriptive image");
  form.set("visibility", "private");
  for (const [key, value] of Object.entries(overrides)) form.set(key, value);
  return form;
}

beforeEach(() => {
  collaborators.requireAdmin.mockReset().mockResolvedValue({ subject: "admin" });
  collaborators.getAdminSupabaseClient.mockReset();
  collaborators.uploadMedia.mockReset();
  collaborators.deleteMediaFile.mockReset();
  collaborators.createAdminSignedUrl.mockReset();
  collaborators.revalidatePath.mockReset();
});

describe("media server actions", () => {
  it("requires admin authorization before accessing media", async () => {
    collaborators.requireAdmin.mockRejectedValueOnce(new Error("Unauthorized"));
    await expect(
      uploadMediaAction({ status: "idle" }, metadataForm()),
    ).rejects.toThrow("Unauthorized");
    expect(collaborators.getAdminSupabaseClient).not.toHaveBeenCalled();
  });

  it("validates the upload envelope and delegates file integrity checks to the storage service", async () => {
    const mock = createClient();
    setAvailable(mock);
    const form = metadataForm();
    form.set("file", new File(["%PDF-1.7"], "proof.pdf", { type: "application/pdf" }));
    collaborators.uploadMedia.mockResolvedValue({
      success: true,
      media: { original_filename: "proof.pdf" },
    });

    await expect(uploadMediaAction({ status: "idle" }, form)).resolves.toMatchObject({
      status: "success",
    });
    expect(collaborators.uploadMedia).toHaveBeenCalledWith(
      expect.objectContaining({
        originalFilename: "proof.pdf",
        declaredMimeType: "application/pdf",
        folder: "general",
        state: "ready",
        visibility: "private",
      }),
    );

    collaborators.uploadMedia.mockClear();
    const oversized = metadataForm();
    oversized.set(
      "file",
      new File([new Uint8Array(10 * 1024 * 1024 + 1)], "too-large.pdf", {
        type: "application/pdf",
      }),
    );
    await expect(uploadMediaAction({ status: "idle" }, oversized)).resolves.toMatchObject({
      status: "invalid",
      message: expect.stringContaining("upload limits"),
    });
    expect(collaborators.uploadMedia).not.toHaveBeenCalled();

    collaborators.uploadMedia.mockResolvedValue({
      success: false,
      error: "Storage upload failed: private backend detail",
    });
    await expect(uploadMediaAction({ status: "idle" }, form)).resolves.toMatchObject({
      status: "error",
      message: "The file could not be stored. Check its format and storage availability, then try again.",
    });
  });

  it("updates only validated editable fields with a normalized UUID", async () => {
    const mock = createClient();
    setAvailable(mock);
    const form = metadataForm({
      id: mediaId.toUpperCase(),
      alt_text: "  Updated description  ",
      visibility: "unlisted",
    });

    await expect(
      updateMediaMetadataAction({ status: "idle" }, form),
    ).resolves.toMatchObject({ status: "success" });
    expect(mock.calls).toContainEqual(
      expect.objectContaining({
        table: "media",
        operation: "update",
        payload: { alt_text: "Updated description", visibility: "unlisted" },
        conditions: [["id", mediaId]],
      }),
    );
  });

  it("creates a signed preview from the database path rather than accepting a client path", async () => {
    const mock = createClient();
    setAvailable(mock);
    collaborators.createAdminSignedUrl.mockResolvedValue({
      success: true,
      signedUrl: "https://signed.example/temporary",
      expiresAt: 123,
    });

    await expect(createMediaPreviewAction(mediaId)).resolves.toMatchObject({
      success: true,
      signedUrl: "https://signed.example/temporary",
    });
    expect(collaborators.createAdminSignedUrl).toHaveBeenCalledWith(
      "general/2026/file.png",
      900,
    );
  });

  it("blocks deletion when any relationship is in use and fails closed on check errors", async () => {
    const linked = createClient((call) =>
      call.table === "certificate_media"
        ? { data: [{ media_id: mediaId }], error: null }
        : defaultResponse(call),
    );
    setAvailable(linked);
    await expect(deleteMediaAction(mediaId)).resolves.toMatchObject({
      success: false,
      inUse: true,
      message: expect.stringContaining("certificates"),
    });
    expect(collaborators.deleteMediaFile).not.toHaveBeenCalled();

    const failedCheck = createClient((call) =>
      call.table === "project_media"
        ? { data: null, error: { message: "denied" } }
        : defaultResponse(call),
    );
    setAvailable(failedCheck);
    await expect(deleteMediaAction(mediaId)).resolves.toMatchObject({
      success: false,
      message: expect.stringContaining("Nothing was deleted"),
    });
    expect(collaborators.deleteMediaFile).not.toHaveBeenCalled();
  });

  it("does not pass records from an unsupported bucket to the fixed-bucket delete service", async () => {
    const mock = createClient((call) =>
      call.table === "media"
        ? { data: { storage_bucket: "another-bucket" }, error: null }
        : { data: [], error: null },
    );
    setAvailable(mock);

    await expect(deleteMediaAction(mediaId)).resolves.toMatchObject({
      success: false,
      message: expect.stringContaining("unsupported"),
    });
    expect(mock.calls.map(({ table }) => table)).toEqual(["media"]);
    expect(collaborators.deleteMediaFile).not.toHaveBeenCalled();
  });

  it("uses the established deletion service only after all relationship checks are clear", async () => {
    const mock = createClient();
    setAvailable(mock);
    collaborators.deleteMediaFile.mockResolvedValue({ success: true });

    await expect(deleteMediaAction(mediaId)).resolves.toMatchObject({
      success: true,
    });
    expect(mock.calls.map(({ table }) => table)).toEqual([
      "media",
      "achievement_media",
      "certificate_media",
      "project_media",
    ]);
    expect(collaborators.deleteMediaFile).toHaveBeenCalledWith(mediaId);
  });
});
