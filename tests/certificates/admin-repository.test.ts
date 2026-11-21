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

import {
  certificateColumns,
  getAdminCertificateData,
} from "@/features/certificates/server/admin-repository";

type Row = Record<string, unknown>;
type PageResult = { data: Row[] | null; error: unknown; count: number | null };
type QueryCall = {
  table: string;
  columns: string;
  count: unknown;
  orders: Array<[string, { ascending?: boolean } | undefined]>;
  range: [number, number];
};
type PageHandler = (table: string, from: number, to: number) => PageResult;

function certificate(id: string, suffix = id): Row {
  return {
    id,
    slug: `certificate-${suffix}`,
    title: `Certificate ${suffix}`,
    issuer: "Issuer",
    description: `Description ${suffix}`,
    issued_on: "2026-01-01",
    verification: "verified",
    visibility: "public",
    publication_state: "published",
    featured: false,
    sort_order: 1,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-02-01T00:00:00.000Z",
  };
}

function success(data: Row[] = [], count = data.length): PageResult {
  return { data, error: null, count };
}

function createClient(getPage: PageHandler = () => success()) {
  const calls: QueryCall[] = [];
  const from = vi.fn((table: string) => ({
    select: (columns: string, options?: { count?: string }) => {
      const orders: QueryCall["orders"] = [];
      return {
        order: (column: string, orderOptions?: { ascending?: boolean }) => {
          orders.push([column, orderOptions]);
          return {
            order: (nextColumn: string, nextOptions?: { ascending?: boolean }) => {
              orders.push([nextColumn, nextOptions]);
              return { range: (fromIndex: number, toIndex: number) => page(fromIndex, toIndex) };
            },
            range: (fromIndex: number, toIndex: number) => page(fromIndex, toIndex),
          };
        },
      };

      function page(fromIndex: number, toIndex: number) {
        calls.push({ table, columns, count: options?.count, orders: [...orders], range: [fromIndex, toIndex] });
        return Promise.resolve(getPage(table, fromIndex, toIndex));
      }
    },
  }));

  return { client: { from }, from, calls };
}

function setAvailableClient(mock: ReturnType<typeof createClient>) {
  collaborators.getAdminSupabaseClient.mockResolvedValue({ status: "available", client: mock.client });
}

const expectedTables = [
  "certificates",
  "achievements",
  "skills",
  "projects",
  "media",
  "certificate_private_metadata",
  "certificate_achievements",
  "certificate_skills",
  "certificate_projects",
  "certificate_media",
];

beforeEach(() => {
  collaborators.requireAdmin.mockResolvedValue({ subject: "admin" });
});

describe("getAdminCertificateData", () => {
  it("authorizes, loads records and relations, and maps the production return shape", async () => {
    const mock = createClient((table) => {
      const rows: Record<string, Row[]> = {
        certificates: [certificate("certificate-1"), certificate("certificate-2", "two")],
        achievements: [{ id: "achievement-1", title: "AWS" }],
        skills: [{ id: "skill-1", title: "Architecture" }],
        projects: [{ id: "project-1", title: "Portfolio" }],
        media: [
          { id: "media-primary", original_filename: "z-primary.pdf", state: "ready", mime_type: "application/pdf", byte_size: 10 },
          { id: "media-evidence", original_filename: "a-evidence.png", state: "pending", mime_type: "image/png", byte_size: 20 },
          { id: "media-other", original_filename: "other-certificate.jpg", state: "quarantined", mime_type: "image/jpeg", byte_size: 30 },
          { id: "media-detached", original_filename: "not-selectable.webp", state: "pending", mime_type: "image/webp", byte_size: 40 },
        ],
        certificate_private_metadata: [{ certificate_id: "certificate-1", credential_reference: "REF-1", private_notes: "Notes" }],
        certificate_achievements: [{ certificate_id: "certificate-1", achievement_id: "achievement-1" }, { certificate_id: "certificate-1", achievement_id: "achievement-2" }, { certificate_id: "other", achievement_id: "wrong" }],
        certificate_skills: [{ certificate_id: "certificate-1", skill_id: "skill-1" }],
        certificate_projects: [{ certificate_id: "certificate-1", project_id: "project-1" }],
        certificate_media: [{ certificate_id: "certificate-1", media_id: "media-evidence", media_role: "evidence" }, { certificate_id: "certificate-1", media_id: "media-primary", media_role: "primary" }, { certificate_id: "certificate-2", media_id: "media-other", media_role: "evidence" }],
      };
      return success(rows[table] ?? []);
    });
    setAvailableClient(mock);

    await expect(getAdminCertificateData()).resolves.toEqual({
      status: "ready",
      records: [
        expect.objectContaining({
          id: "certificate-1", credential_reference: "REF-1", private_notes: "Notes",
          achievement_ids: ["achievement-1", "achievement-2"], skill_ids: ["skill-1"], project_ids: ["project-1"], media_ids: ["media-evidence", "media-primary"],
          documents: [
            { id: "media-primary", filename: "z-primary.pdf", state: "ready", mimeType: "application/pdf", byteSize: 10, role: "primary" },
            { id: "media-evidence", filename: "a-evidence.png", state: "pending", mimeType: "image/png", byteSize: 20, role: "evidence" },
          ],
        }),
        expect.objectContaining({ id: "certificate-2", credential_reference: null, private_notes: null, achievement_ids: [], skill_ids: [], project_ids: [], media_ids: ["media-other"], documents: [{ id: "media-other", filename: "other-certificate.jpg", state: "quarantined", mimeType: "image/jpeg", byteSize: 30, role: "evidence" }] }),
      ],
      achievements: [{ id: "achievement-1", label: "AWS" }],
      skills: [{ id: "skill-1", label: "Architecture" }],
      projects: [{ id: "project-1", label: "Portfolio" }],
      media: [
        { id: "media-primary", label: "z-primary.pdf", state: "ready" },
      ],
    });
    expect(collaborators.requireAdmin).toHaveBeenCalledWith("/admin/certificates");
    expect(mock.calls.map((call) => call.table)).toEqual(expectedTables);
    expect(mock.calls.find((call) => call.table === "certificates")).toMatchObject({ columns: certificateColumns, count: "exact", orders: [["updated_at", { ascending: false }], ["id", undefined]], range: [0, 999] });
    expect(mock.calls.find((call) => call.table === "certificate_media")).toMatchObject({ orders: [["certificate_id", undefined], ["media_id", undefined]] });
  });

  it("returns ready empty collections for empty tables", async () => {
    const mock = createClient();
    setAvailableClient(mock);
    await expect(getAdminCertificateData()).resolves.toEqual({ status: "ready", records: [], achievements: [], skills: [], projects: [], media: [] });
  });

  it("does not access the database when authorization rejects", async () => {
    const mock = createClient();
    setAvailableClient(mock);
    collaborators.requireAdmin.mockRejectedValue(new Error("Unauthorized"));
    await expect(getAdminCertificateData()).rejects.toThrow("Unauthorized");
    expect(mock.from).not.toHaveBeenCalled();
  });

  it("returns unavailable or error when admin database initialization is not available", async () => {
    collaborators.getAdminSupabaseClient.mockResolvedValueOnce({ status: "unavailable" });
    await expect(getAdminCertificateData()).resolves.toEqual({ status: "unavailable" });
    collaborators.getAdminSupabaseClient.mockResolvedValueOnce({ status: "error" });
    await expect(getAdminCertificateData()).resolves.toEqual({ status: "error" });
  });

  it.each(["certificates", "certificate_achievements", "media", "certificate_private_metadata"])("returns error when %s fails", async (failedTable) => {
    const mock = createClient((table) => table === failedTable ? { data: null, error: { message: "denied" }, count: null } : success());
    setAvailableClient(mock);
    await expect(getAdminCertificateData()).resolves.toEqual({ status: "error" });
  });

  it("loads a multi-page exact-count result with stable ranges and no duplicated certificate records", async () => {
    const firstPage = Array.from({ length: 1000 }, (_, index) => certificate(`certificate-${index}`));
    const mock = createClient((table, from) => {
      if (table !== "certificates") return success();
      return from === 0 ? success(firstPage, 1001) : success([certificate("certificate-1000")], 1001);
    });
    setAvailableClient(mock);
    const result = await getAdminCertificateData();
    expect(result.status).toBe("ready");
    if (result.status !== "ready") throw new Error("Expected ready result.");
    expect(result.records).toHaveLength(1001);
    expect(new Set(result.records.map((record) => record.id)).size).toBe(1001);
    expect(mock.calls.filter((call) => call.table === "certificates").map((call) => call.range)).toEqual([[0, 999], [1000, 1999]]);
  });

  it.each([
    ["exact counts change between pages", (from: number) => from === 0 ? success(Array.from({ length: 1000 }, (_, index) => certificate(`certificate-${index}`)), 1001) : success([certificate("last")], 1002)],
    ["a count is missing", () => ({ data: [], error: null, count: null })],
    ["a later page errors", (from: number) => from === 0 ? success(Array.from({ length: 1000 }, (_, index) => certificate(`certificate-${index}`)), 1001) : { data: null, error: { message: "later failure" }, count: 1001 }],
    ["a short intermediate page is returned", (from: number) => from === 0 ? success(Array.from({ length: 1000 }, (_, index) => certificate(`certificate-${index}`)), 2001) : success(Array.from({ length: 999 }, (_, index) => certificate(`short-${index}`)), 2001)],
    ["a page is oversized", () => success([certificate("first"), certificate("second")], 1)],
    ["a page is missing", (from: number) => from === 0 ? success(Array.from({ length: 1000 }, (_, index) => certificate(`certificate-${index}`)), 1001) : success([], 1001)],
  ])("fails closed when %s", async (_reason, certificatePage) => {
    const mock = createClient((table, from) => table === "certificates" ? certificatePage(from) : success());
    setAvailableClient(mock);
    await expect(getAdminCertificateData()).resolves.toEqual({ status: "error" });
  });
});
