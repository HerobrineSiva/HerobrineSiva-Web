import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDefaultProfileStudioConfig } from "@/features/identity/config";
import { AVATAR_MAX_FILE_SIZE } from "@/features/identity/constants";

const collaborators = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  requireFreshAdminMfa: vi.fn(),
  getAdminSupabaseClient: vi.fn(),
  uploadMedia: vi.fn(),
  deleteMediaFile: vi.fn(),
  createAdminSignedUrl: vi.fn(),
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
vi.mock("@/services/storage/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/storage/server")>();
  return {
    ...actual,
    uploadMedia: collaborators.uploadMedia,
    deleteMediaFile: collaborators.deleteMediaFile,
    createAdminSignedUrl: collaborators.createAdminSignedUrl,
  };
});

import {
  discardIdentityDraftAction,
  publishIdentityStudioAction,
  removeDraftAvatarAction,
  saveIdentityDraftAction,
  uploadProfileAvatarAction,
} from "@/features/identity/server/actions";

const profileId = "b2222222-2222-4222-8222-222222222222";
const draftAvatarId = "c3333333-3333-4333-8333-333333333333";
const publishedAvatarId = "d4444444-4444-4444-8444-444444444444";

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
        const call = { table, operation: `${operation}${suffix}`, payload, conditions: [...conditions] };
        calls.push(call);
        return responder(call);
      };
      const builder = {
        eq(col: string, val: unknown) {
          conditions.push([col, val]);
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
      };
      return builder;
    };

    return {
      select: () => query("select"),
      insert: (payload: unknown) => query("insert", payload),
      update: (payload: unknown) => query("update", payload),
    };
  });

  const rpc = vi.fn((name: string, args: unknown) => {
    const call = { table: "rpc", operation: name, payload: args, conditions: [] };
    calls.push(call);
    return Promise.resolve(responder(call));
  });

  return { client: { from, rpc }, calls };
}

function pngBuffer() {
  return Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
}

function pdfBuffer() {
  return Buffer.from("%PDF-1.7\n");
}

function defaultResponder(call: DbCall): DbResult {
  if (call.table === "profile_owners") {
    return { data: { profile_id: profileId } };
  }
  if (call.table === "profiles") {
    return {
      data: {
        id: profileId,
        slug: "herobrinesiva",
        display_name: "HerobrineSiva",
        biography: "Existing bio",
      },
    };
  }
  if (call.table === "profile_studio_configs" && call.operation === "select-maybeSingle") {
    return {
      data: {
        profile_id: profileId,
        draft_version: 2,
        published_version: 1,
        published_config: createDefaultProfileStudioConfig({ displayName: "HerobrineSiva" }),
        draft_avatar_media_id: draftAvatarId,
        published_avatar_media_id: publishedAvatarId,
      },
    };
  }
  if (call.table === "profile_studio_configs" && call.operation === "update-maybeSingle") {
    return { data: { draft_version: 3 } };
  }
  if (call.table === "media" && call.operation === "select-maybeSingle") {
    return {
      data: {
        id: publishedAvatarId,
        storage_path: "avatars/2026/published.webp",
        original_filename: "published.webp",
        mime_type: "image/webp",
        byte_size: 1200,
      },
    };
  }
  if (call.table === "rpc" && call.operation === "publish_profile_studio") {
    return {
      data: [
        {
          profile_id: profileId,
          draft_version: 4,
          published_version: 2,
          published_at: "2026-12-05T12:00:00Z",
        },
      ],
    };
  }
  return { data: null };
}

beforeEach(() => {
  collaborators.requireAdmin.mockReset().mockResolvedValue({
    subject: "owner-user-1",
    role: "owner",
    expiresAt: "",
  });
  collaborators.requireFreshAdminMfa.mockReset().mockResolvedValue({
    status: "verified",
    session: { subject: "owner-user-1", role: "owner", expiresAt: "" },
  });
  collaborators.getAdminSupabaseClient.mockReset();
  collaborators.uploadMedia.mockReset();
  collaborators.deleteMediaFile.mockReset().mockResolvedValue({ success: true });
  collaborators.createAdminSignedUrl.mockReset().mockResolvedValue({
    success: true,
    signedUrl: "https://signed.example/avatar.webp",
    expiresAt: 1999999999,
  });
  collaborators.revalidatePath.mockReset();
});

describe("Identity Studio server actions", () => {
  it("blocks non-owner admin users from saving drafts or publishing", async () => {
    collaborators.requireAdmin.mockResolvedValue({
      subject: "admin-user-2",
      role: "admin",
      expiresAt: "",
    });
    collaborators.requireFreshAdminMfa.mockResolvedValue({
      status: "verified",
      session: { subject: "admin-user-2", role: "admin", expiresAt: "" },
    });

    const saveResult = await saveIdentityDraftAction(createDefaultProfileStudioConfig(), 0);
    expect(saveResult.status).toBe("error");
    expect(collaborators.getAdminSupabaseClient).not.toHaveBeenCalled();

    const publishResult = await publishIdentityStudioAction(
      "123456",
      createDefaultProfileStudioConfig(),
      2,
    );
    expect(publishResult.status).toBe("error");
    expect(collaborators.getAdminSupabaseClient).not.toHaveBeenCalled();
  });

  it("saves drafts without modifying published_config or profiles and rejects stale versions", async () => {
    const mock = createClient(defaultResponder);
    collaborators.getAdminSupabaseClient.mockResolvedValue({
      status: "available",
      client: mock.client,
    });

    const draft = createDefaultProfileStudioConfig();
    draft.identity.displayName = "Draft Name";

    const okResult = await saveIdentityDraftAction(draft, 2);
    expect(okResult).toMatchObject({
      status: "success",
      draftVersion: 3,
    });

    const updateCall = mock.calls.find(
      (c) => c.table === "profile_studio_configs" && c.operation === "update-maybeSingle",
    );
    expect(updateCall?.payload).not.toHaveProperty("published_config");
    expect(mock.calls.some((c) => c.table === "profiles" && c.operation.startsWith("update"))).toBe(false);

    const conflictResult = await saveIdentityDraftAction(draft, 1);
    expect(conflictResult.status).toBe("conflict");
  });

  it("reports database failures and concurrent first-save collisions without false success", async () => {
    const failingRead = createClient((call) => {
      if (call.table === "profile_studio_configs" && call.operation === "select-maybeSingle") {
        return { data: null, error: { code: "08006" } };
      }
      return defaultResponder(call);
    });
    collaborators.getAdminSupabaseClient.mockResolvedValue({
      status: "available",
      client: failingRead.client,
    });

    await expect(
      saveIdentityDraftAction(createDefaultProfileStudioConfig(), 2),
    ).resolves.toMatchObject({ status: "error" });

    const insertRace = createClient((call) => {
      if (call.table === "profile_studio_configs" && call.operation === "select-maybeSingle") {
        return { data: null };
      }
      if (call.table === "profile_studio_configs" && call.operation === "insert-single") {
        return { data: null, error: { code: "23505" } };
      }
      return defaultResponder(call);
    });
    collaborators.getAdminSupabaseClient.mockResolvedValue({
      status: "available",
      client: insertRace.client,
    });

    await expect(
      saveIdentityDraftAction(createDefaultProfileStudioConfig(), 0),
    ).resolves.toMatchObject({ status: "conflict" });
    expect(
      insertRace.calls.some(
        (call) =>
          call.table === "profile_studio_configs" &&
          call.operation === "insert-single",
      ),
    ).toBe(true);
  });

  it("rejects malformed optimistic draft versions", async () => {
    const mock = createClient(defaultResponder);
    collaborators.getAdminSupabaseClient.mockResolvedValue({
      status: "available",
      client: mock.client,
    });

    await expect(
      saveIdentityDraftAction(createDefaultProfileStudioConfig(), Number.NaN),
    ).resolves.toMatchObject({ status: "invalid" });
    expect(
      mock.calls.some((call) => call.table === "profile_studio_configs"),
    ).toBe(false);
  });

  it("uploads draft profile pictures privately, rejects PDFs, and preserves published avatar", async () => {
    const mock = createClient(defaultResponder);
    collaborators.getAdminSupabaseClient.mockResolvedValue({
      status: "available",
      client: mock.client,
    });

    expect(AVATAR_MAX_FILE_SIZE).toBe(5 * 1024 * 1024);
    const oversizedForm = new FormData();
    oversizedForm.set(
      "file",
      new File(
        [new Uint8Array(AVATAR_MAX_FILE_SIZE + 1)],
        "oversized.png",
        { type: "image/png" },
      ),
    );
    oversizedForm.set("expected_draft_version", "2");
    const oversizedResult = await uploadProfileAvatarAction(oversizedForm);
    expect(oversizedResult).toMatchObject({ status: "invalid" });
    expect(collaborators.uploadMedia).not.toHaveBeenCalled();

    const pdfForm = new FormData();
    pdfForm.set("file", new File([pdfBuffer()], "doc.pdf", { type: "application/pdf" }));
    pdfForm.set("expected_draft_version", "2");
    const pdfResult = await uploadProfileAvatarAction(pdfForm);
    expect(pdfResult.status).toBe("invalid");
    expect(collaborators.uploadMedia).not.toHaveBeenCalled();

    const newAvatarId = "e5555555-5555-4555-8555-555555555555";
    collaborators.uploadMedia.mockResolvedValue({
      success: true,
      media: {
        id: newAvatarId,
        storage_bucket: "archive-private",
        storage_path: "avatars/2026/new.png",
        original_filename: "avatar.png",
        media_type: "image",
        mime_type: "image/png",
        byte_size: 10,
        alt_text: "My portrait",
        state: "ready",
        visibility: "private",
        uploaded_by: "owner-user-1",
        created_at: "",
        updated_at: "",
      },
    });

    const pngForm = new FormData();
    pngForm.set("file", new File([pngBuffer()], "avatar.png", { type: "image/png" }));
    pngForm.set("alt_text", "My portrait");
    pngForm.set("expected_draft_version", "2");

    const uploadResult = await uploadProfileAvatarAction(pngForm);
    expect(uploadResult).toMatchObject({
      status: "success",
      draftVersion: 3,
      avatar: {
        mediaId: newAvatarId,
        signedUrl: "https://signed.example/avatar.webp",
      },
    });
    expect(collaborators.uploadMedia).toHaveBeenCalledWith(
      expect.objectContaining({
        folder: "avatars",
        visibility: "private",
        state: "ready",
      }),
    );
    // Cleans up previous draft-only avatar, never publishedAvatarId
    expect(collaborators.deleteMediaFile).toHaveBeenCalledWith(draftAvatarId);
  });

  it("removes draft avatar and discards drafts back to published state without deleting published avatar", async () => {
    const mock = createClient(defaultResponder);
    collaborators.getAdminSupabaseClient.mockResolvedValue({
      status: "available",
      client: mock.client,
    });

    const removeResult = await removeDraftAvatarAction(2);
    expect(removeResult).toMatchObject({ status: "success", draftVersion: 3, avatar: null });
    expect(collaborators.deleteMediaFile).toHaveBeenCalledWith(draftAvatarId);

    const discardResult = await discardIdentityDraftAction(2);
    expect(discardResult).toMatchObject({
      status: "success",
      draftVersion: 3,
      avatar: { mediaId: publishedAvatarId },
    });
  });

  it("publishes only after fresh MFA verification and revalidates /profile", async () => {
    collaborators.requireFreshAdminMfa.mockResolvedValue({
      status: "invalid",
      message: "Enter a new six-digit code.",
    });
    const rejected = await publishIdentityStudioAction(
      "000000",
      createDefaultProfileStudioConfig(),
      2,
    );
    expect(rejected.status).toBe("invalid");
    expect(collaborators.getAdminSupabaseClient).not.toHaveBeenCalled();

    collaborators.requireFreshAdminMfa.mockResolvedValue({
      status: "verified",
      session: { subject: "owner-user-1", role: "owner", expiresAt: "" },
    });
    const mock = createClient(defaultResponder);
    collaborators.getAdminSupabaseClient.mockResolvedValue({
      status: "available",
      client: mock.client,
    });

    const draft = createDefaultProfileStudioConfig();
    draft.identity.displayName = "Published Name";
    const published = await publishIdentityStudioAction("123456", draft, 2);

    expect(published).toMatchObject({
      status: "success",
      draftVersion: 4,
      publishedVersion: 2,
    });
    expect(mock.client.rpc).toHaveBeenCalledWith("publish_profile_studio", {
      p_expected_draft_version: 3,
    });
    expect(collaborators.revalidatePath).toHaveBeenCalledWith("/profile");
    expect(collaborators.revalidatePath).toHaveBeenCalledWith("/admin/identity");
  });

  it("does not claim publication success when the database is unavailable", async () => {
    collaborators.getAdminSupabaseClient.mockResolvedValue({
      status: "unavailable",
      reason: "database_token_unavailable",
    });

    await expect(
      publishIdentityStudioAction(
        "123456",
        createDefaultProfileStudioConfig(),
        2,
      ),
    ).resolves.toMatchObject({ status: "unavailable" });
    expect(collaborators.revalidatePath).not.toHaveBeenCalled();
  });
});
