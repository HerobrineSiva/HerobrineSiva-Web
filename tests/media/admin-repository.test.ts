import { beforeEach, describe, expect, it, vi } from "vitest";

const collaborators = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  getAdminSupabaseClient: vi.fn(),
}));

vi.mock("@/features/auth/server/access", () => ({
  requireAdmin: collaborators.requireAdmin,
}));
vi.mock("@/services/database/server", () => ({
  getAdminSupabaseClient: collaborators.getAdminSupabaseClient,
}));

import { getAdminMediaData, mediaColumns } from "@/features/media/server/admin-repository";

type Row = Record<string, unknown>;
type PageResult = { data: Row[] | null; error: unknown; count: number | null };
type PageHandler = (table: string, from: number, to: number) => PageResult;

function success(data: Row[] = [], count = data.length): PageResult {
  return { data, error: null, count };
}

function createClient(getPage: PageHandler = () => success()) {
  const calls: { table: string; columns: string; range: [number, number] }[] = [];
  const from = vi.fn((table: string) => ({
    select: (columns: string) => {
      const builder = {
        order() {
          return builder;
        },
        range(from: number, to: number) {
          calls.push({ table, columns, range: [from, to] });
          return Promise.resolve(getPage(table, from, to));
        },
      };
      return builder;
    },
  }));
  return { client: { from }, calls, from };
}

beforeEach(() => {
  collaborators.requireAdmin.mockReset().mockResolvedValue({ subject: "admin" });
  collaborators.getAdminSupabaseClient.mockReset();
});

describe("getAdminMediaData", () => {
  it("authorizes, lists metadata without storage paths, and maps all linked record types", async () => {
    const mock = createClient((table) => {
      const rows: Record<string, Row[]> = {
        media: [{
          id: "media-1",
          original_filename: "archive.png",
          media_type: "image",
          mime_type: "image/png",
          byte_size: 2048,
          alt_text: "Archive",
          state: "ready",
          visibility: "private",
          uploaded_by: "owner",
          created_at: "2026-01-01T00:00:00.000Z",
          updated_at: "2026-01-02T00:00:00.000Z",
        }],
        achievements: [{ id: "achievement-1", title: "First" }],
        certificates: [{ id: "certificate-1", title: "Credential" }],
        projects: [{ id: "project-1", title: "Archive project" }],
        achievement_media: [{ media_id: "media-1", achievement_id: "achievement-1" }],
        certificate_media: [{ media_id: "media-1", certificate_id: "certificate-1" }],
        project_media: [{ media_id: "media-1", project_id: "project-1" }],
      };
      return success(rows[table] ?? []);
    });
    collaborators.getAdminSupabaseClient.mockResolvedValue({
      status: "available",
      client: mock.client,
    });

    await expect(getAdminMediaData()).resolves.toMatchObject({
      status: "ready",
      records: [{
        id: "media-1",
        usages: [
          { kind: "achievement", title: "First" },
          { kind: "certificate", title: "Credential" },
          { kind: "project", title: "Archive project" },
        ],
      }],
    });
    expect(collaborators.requireAdmin).toHaveBeenCalledWith("/admin/media");
    expect(mock.calls).toHaveLength(7);
    expect(mock.calls.find(({ table }) => table === "media")?.columns).toBe(mediaColumns);
    expect(mediaColumns).not.toContain("storage_path");
    expect(mediaColumns).not.toContain("storage_bucket");
  });

  it("reports unavailable database access and fails closed on incomplete queries", async () => {
    collaborators.getAdminSupabaseClient.mockResolvedValueOnce({ status: "unavailable" });
    await expect(getAdminMediaData()).resolves.toEqual({ status: "unavailable" });

    const failed = createClient((table) =>
      table === "media"
        ? { data: null, error: { message: "denied" }, count: null }
        : success(),
    );
    collaborators.getAdminSupabaseClient.mockResolvedValueOnce({
      status: "available",
      client: failed.client,
    });
    await expect(getAdminMediaData()).resolves.toEqual({ status: "error" });
  });
});
