import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  getAdminSupabaseClient: vi.fn(),
  uploadMedia: vi.fn(),
  deleteMediaFile: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/features/auth/server/access", () => ({
  requireAdmin: mocks.requireAdmin,
}));
vi.mock("@/services/database/server", () => ({
  getAdminSupabaseClient: mocks.getAdminSupabaseClient,
}));
vi.mock("@/services/storage/server", () => ({
  MAX_FILE_SIZE: 10 * 1024 * 1024,
  uploadMedia: mocks.uploadMedia,
  deleteMediaFile: mocks.deleteMediaFile,
}));

import {
  deleteProjectAction,
  saveProjectAction,
  setProjectPublicationAction,
} from "@/features/projects/server/actions";

const projectId = "a1111111-1111-4111-8111-111111111111";
const mediaId = "b2222222-2222-4222-8222-222222222222";

function createAdminDb(
  rpcResponder: (name: string, args: unknown) => unknown = () => ({
    data: projectId,
    error: null,
  }),
) {
  const rpc = vi.fn((name: string, args: unknown) =>
    Promise.resolve(rpcResponder(name, args)),
  );
  const calls: { table: string; op: string; id?: unknown }[] = [];
  const from = vi.fn((table: string) => {
    let op = "select";
    let id: unknown;
    const builder = {
      delete() {
        op = "delete";
        return builder;
      },
      eq(_col: string, val: unknown) {
        id = val;
        return builder;
      },
      select() {
        return builder;
      },
      maybeSingle() {
        calls.push({ table, op, id });
        return Promise.resolve({
          data: { id: projectId, slug: "legacy-archive" },
          error: null,
        });
      },
    };
    return builder;
  });
  return { client: { rpc, from }, rpc, calls };
}

function makeProjectForm(overrides: Record<string, string> = {}) {
  const form = new FormData();
  form.set("id", overrides.id ?? "");
  form.set("title", overrides.title ?? "Legacy Archive");
  form.set("slug", overrides.slug ?? "legacy-archive");
  form.set("summary", overrides.summary ?? "A personal digital archive.");
  form.set("overview", overrides.overview ?? "Full project architecture.");
  form.set("status", overrides.status ?? "in_progress");
  form.set("year", overrides.year ?? "2026");
  form.set("visibility", overrides.visibility ?? "private");
  form.set("publicationState", overrides.publicationState ?? "draft");
  form.set("sortOrder", overrides.sortOrder ?? "0");
  form.set("technologies", overrides.technologies ?? "Next.js, TypeScript");
  form.append("categories", "web");
  return form;
}

beforeEach(() => {
  mocks.requireAdmin.mockReset().mockResolvedValue({
    subject: "admin-id",
    role: "admin",
  });
  mocks.getAdminSupabaseClient.mockReset();
  mocks.uploadMedia.mockReset();
  mocks.deleteMediaFile.mockReset().mockResolvedValue({ success: true });
  mocks.revalidatePath.mockReset();
});

describe("Projects server actions", () => {
  it("rejects unauthorized roles before touching the database", async () => {
    mocks.requireAdmin.mockResolvedValueOnce({
      subject: "visitor-id",
      role: "visitor",
    });

    await expect(
      saveProjectAction(null, makeProjectForm()),
    ).resolves.toMatchObject({ status: "forbidden" });
    expect(mocks.getAdminSupabaseClient).not.toHaveBeenCalled();
  });

  it("creates and updates a project via save_project_with_relations RPC", async () => {
    const db = createAdminDb();
    mocks.getAdminSupabaseClient.mockResolvedValue({
      status: "available",
      client: db.client,
    });

    await expect(
      saveProjectAction(null, makeProjectForm()),
    ).resolves.toMatchObject({ status: "success", projectId });
    expect(db.rpc).toHaveBeenCalledWith(
      "save_project_with_relations",
      expect.objectContaining({
        p_id: null,
        p_slug: "legacy-archive",
        p_publication_state: "draft",
        p_visibility: "private",
        p_technologies: ["Next.js", "TypeScript"],
      }),
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/projects");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/projects");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin");

    await expect(
      saveProjectAction(
        null,
        makeProjectForm({
          id: projectId,
          visibility: "public",
          publicationState: "published",
        }),
      ),
    ).resolves.toMatchObject({ status: "success", projectId });
    expect(db.rpc).toHaveBeenLastCalledWith(
      "save_project_with_relations",
      expect.objectContaining({
        p_id: projectId,
        p_publication_state: "published",
        p_visibility: "public",
      }),
    );
  });

  it("rejects zero-byte or invalid image uploads and rolls back uploaded media on RPC failure", async () => {
    const db = createAdminDb(() => ({
      data: null,
      error: { code: "23505", message: "duplicate slug" },
    }));
    mocks.getAdminSupabaseClient.mockResolvedValue({
      status: "available",
      client: db.client,
    });

    const emptyForm = makeProjectForm();
    emptyForm.set("photos", new File([], "empty.png", { type: "image/png" }));
    await expect(saveProjectAction(null, emptyForm)).resolves.toMatchObject({
      status: "invalid",
      fieldErrors: { photos: expect.any(String) },
    });
    expect(mocks.uploadMedia).not.toHaveBeenCalled();

    mocks.uploadMedia.mockResolvedValueOnce({
      success: true,
      media: { id: mediaId },
    });
    const validUploadForm = makeProjectForm();
    validUploadForm.set(
      "photos",
      new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "cover.png", {
        type: "image/png",
      }),
    );
    await expect(
      saveProjectAction(null, validUploadForm),
    ).resolves.toMatchObject({
      status: "invalid",
      fieldErrors: { slug: expect.any(String) },
    });
    expect(mocks.uploadMedia).toHaveBeenCalledWith(
      expect.objectContaining({
        folder: "projects",
        state: "ready",
        originalFilename: "cover.png",
      }),
    );
    expect(mocks.deleteMediaFile).toHaveBeenCalledWith(mediaId);
  });

  it("transitions publication state between published, draft, and archived", async () => {
    const db = createAdminDb(() => ({ data: null, error: null }));
    mocks.getAdminSupabaseClient.mockResolvedValue({
      status: "available",
      client: db.client,
    });

    await expect(
      setProjectPublicationAction(projectId, "published"),
    ).resolves.toMatchObject({ status: "success" });
    await expect(
      setProjectPublicationAction(projectId, "archived"),
    ).resolves.toMatchObject({ status: "success" });
    await expect(
      setProjectPublicationAction(projectId, "draft"),
    ).resolves.toMatchObject({ status: "success" });
    await expect(
      setProjectPublicationAction(projectId, "unknown"),
    ).resolves.toMatchObject({ status: "invalid" });
  });

  it("requires explicit DELETE confirmation before deleting a project", async () => {
    const db = createAdminDb();
    mocks.getAdminSupabaseClient.mockResolvedValue({
      status: "available",
      client: db.client,
    });

    await expect(
      deleteProjectAction(projectId, "cancel"),
    ).resolves.toMatchObject({ status: "invalid" });
    expect(db.calls).toHaveLength(0);

    await expect(
      deleteProjectAction(projectId, "DELETE"),
    ).resolves.toMatchObject({ status: "success" });
    expect(db.calls).toContainEqual({
      table: "projects",
      op: "delete",
      id: projectId,
    });
  });
});
