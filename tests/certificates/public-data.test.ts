import { beforeEach, describe, expect, it, vi } from "vitest";

const collaborators = vi.hoisted(() => ({ getPublicSupabaseClient: vi.fn() }));
vi.mock("@/services/database/server", () => ({ getPublicSupabaseClient: collaborators.getPublicSupabaseClient }));

import {
  getPublicCertificateEvidence,
  getPublicCertificatePrimaryMedia,
  listPublicArchiveRecords,
  listPublicCertificateRelations,
} from "@/services/database/public-archive";
import {
  getCertificateArchiveState,
  getCertificateBySlug,
  getCertificateDetail,
  getFeaturedCertificates,
  getPublicCertificates,
} from "@/features/certificates/data/certificates";

type Result = { data?: unknown; error?: unknown };
type Call = { kind: "query" | "rpc" | "sign"; table?: string; columns?: string; filters?: unknown[]; name?: string; args?: unknown; path?: string; expires?: number };
type Responder = (call: Call) => Result;

const publicCertificate = {
  id: "certificate-1", slug: "public-certificate", title: "Public Certificate", issuer: "Issuer",
  description: "Public description", issued_on: "2026-01-15", verification: "verified", visibility: "public",
  publication_state: "published", featured: true, sort_order: 2, created_at: "2026-01-01",
  credential_reference: "MUST-NOT-LEAK", private_notes: "MUST-NOT-LEAK",
};

function response(data: unknown = null, error: unknown = null): Result { return { data, error }; }

function defaultResponse(call: Call): Result {
  if (call.kind === "query" && call.table === "certificates") return response([publicCertificate]);
  if (call.kind === "query") return response([]);
  if (call.kind === "rpc") return response([]);
  return response({ signedUrl: `https://signed.test/${call.path}` });
}

function createClient(responder: Responder = defaultResponse) {
  const calls: Call[] = [];
  const query = (table: string, columns: string) => {
    const filters: unknown[] = [];
    const finish = () => {
      const call: Call = { kind: "query", table, columns, filters: [...filters] };
      calls.push(call); return responder(call);
    };
    const chain = {
      eq: (column: string, value: unknown) => { filters.push([column, value]); return chain; },
      in: (column: string, values: unknown[]) => { filters.push([column, values]); return Promise.resolve(finish()); },
      order: (_column: string, _options?: unknown) => chain,
      then: <T>(resolve: (value: Result) => T, reject?: (reason: unknown) => T) => Promise.resolve(finish()).then(resolve, reject),
    };
    return chain;
  };
  const client = {
    from: vi.fn((table: string) => ({ select: (columns: string) => query(table, columns) })),
    rpc: vi.fn((name: string, args: unknown) => {
      const call: Call = { kind: "rpc", name, args }; calls.push(call); return Promise.resolve(responder(call));
    }),
    storage: { from: vi.fn(() => ({ createSignedUrl: (path: string, expires: number) => {
      const call: Call = { kind: "sign", path, expires }; calls.push(call);
      const next = responder(call); return Promise.resolve({ data: next.data, error: next.error });
    } })) },
  };
  return { client, calls };
}

function setAvailable(mock: ReturnType<typeof createClient>) {
  collaborators.getPublicSupabaseClient.mockReturnValue({ status: "available", client: mock.client });
}

beforeEach(() => collaborators.getPublicSupabaseClient.mockReset());

describe("public archive query layer", () => {
  it("requests only published, verified public certificate columns in stable public order", async () => {
    const mock = createClient(); setAvailable(mock);
    await expect(listPublicArchiveRecords("certificates")).resolves.toMatchObject({ status: "ready", rows: [expect.objectContaining({ id: "certificate-1" })] });
    const call = mock.calls.find((item) => item.kind === "query" && item.table === "certificates");
    expect(call).toMatchObject({ filters: [["visibility", "public"], ["publication_state", "published"], ["verification", "verified"]] });
    expect(call?.columns).not.toContain("credential_reference"); expect(call?.columns).not.toContain("private_notes");
  });

  it("distinguishes empty public listings from query failures and unavailable database access", async () => {
    const empty = createClient((call) => call.kind === "query" && call.table === "certificates" ? response([]) : defaultResponse(call)); setAvailable(empty);
    await expect(listPublicArchiveRecords("certificates")).resolves.toEqual({ status: "ready", rows: [] });
    const failed = createClient((call) => call.kind === "query" && call.table === "certificates" ? response(null, { message: "denied" }) : defaultResponse(call)); setAvailable(failed);
    await expect(listPublicArchiveRecords("certificates")).resolves.toEqual({ status: "error", reason: "query_failed" });
    collaborators.getPublicSupabaseClient.mockReturnValue({ status: "unavailable" });
    await expect(listPublicArchiveRecords("certificates")).resolves.toEqual({ status: "unavailable" });
  });

  it("loads only requested certificate relations and reports relationship query errors", async () => {
    const mock = createClient((call) => {
      if (call.kind === "query" && call.table === "certificate_achievements") return response([{ certificate_id: "certificate-1", achievements: { id: "achievement-1", slug: "achievement", title: "Achievement" } }]);
      if (call.kind === "query" && call.table === "certificate_skills") return response([{ certificate_id: "certificate-1", skills: { id: "skill-1", slug: "skill", title: "Skill" } }]);
      if (call.kind === "query" && call.table === "certificate_projects") return response([{ certificate_id: "certificate-1", projects: { id: "project-1", slug: "project", title: "Project" } }]);
      return defaultResponse(call);
    }); setAvailable(mock);
    await expect(listPublicCertificateRelations(["certificate-1"])).resolves.toMatchObject({ status: "ready", achievements: [expect.any(Object)], skills: [expect.any(Object)], projects: [expect.any(Object)] });
    expect(mock.calls.filter((call) => call.kind === "query").every((call) => call.filters?.some((filter) => Array.isArray(filter) && filter[0] === "certificate_id"))).toBe(true);
    const failed = createClient((call) => call.kind === "query" && call.table === "certificate_skills" ? response(null, { message: "denied" }) : defaultResponse(call)); setAvailable(failed);
    await expect(listPublicCertificateRelations(["certificate-1"])).resolves.toMatchObject({ status: "error", achievements: [], skills: [], projects: [] });
  });

  it("uses the eligibility RPCs with the requested certificate id and preserves RPC failures", async () => {
    const mock = createClient((call) => call.kind === "rpc" && call.name === "get_public_certificate_primary_media" ? response(null, { message: "denied" }) : defaultResponse(call)); setAvailable(mock);
    await expect(getPublicCertificatePrimaryMedia("certificate-1")).resolves.toEqual({ status: "error", reason: "query_failed" });
    expect(mock.calls).toContainEqual({ kind: "rpc", name: "get_public_certificate_primary_media", args: { requested_certificate_id: "certificate-1" } });
    await expect(getPublicCertificateEvidence("certificate-1")).resolves.toMatchObject({ status: "ready", rows: [] });
  });
});

describe("public certificate museum data", () => {
  it("maps public records, scoped relationships, eligible primary media, evidence, and never exposes private metadata", async () => {
    const second = { ...publicCertificate, id: "certificate-2", slug: "second", title: "Second", featured: false };
    const mock = createClient((call) => {
      if (call.kind === "query" && call.table === "certificates") return response([publicCertificate, second]);
      if (call.kind === "query" && call.table === "certificate_achievements") return response([{ certificate_id: "certificate-1", achievements: { id: "achievement-1", slug: "award", title: "Award" } }, { certificate_id: "other", achievements: { id: "leak", slug: "leak", title: "Leak" } }]);
      if (call.kind === "query" && call.table === "certificate_skills") return response([{ certificate_id: "certificate-1", skills: { id: "skill-1", slug: "typescript", title: "TypeScript" } }]);
      if (call.kind === "query" && call.table === "certificate_projects") return response([{ certificate_id: "certificate-1", projects: { id: "project-1", slug: "museum", title: "Museum" } }]);
      if (call.kind === "rpc" && call.name === "get_public_certificate_primary_media") return response([{ media_id: "media-1", storage_path: "certificates/primary.png", original_filename: "primary.png", mime_type: "image/png", alt_text: null }]);
      if (call.kind === "rpc" && call.name === "get_public_certificate_evidence") return response([{ media_id: "media-2", storage_path: "certificates/evidence.pdf", original_filename: "evidence.pdf", mime_type: "application/pdf", alt_text: "Evidence" }, { media_id: "media-3", storage_path: "certificates/evidence.webp", original_filename: "evidence.webp", mime_type: "image/webp", alt_text: null }]);
      return defaultResponse(call);
    }); setAvailable(mock);
    const result = await getPublicCertificates();
    expect(result).toMatchObject({ status: "ready" }); if (result.status !== "ready") throw new Error("Expected ready data.");
    expect(result.records[0]).toMatchObject({ id: "certificate-1", year: 2026, status: "Verified", visibility: "Public", media: { src: "https://signed.test/certificates/primary.png", mediaType: "Image", filename: "primary.png" }, supportingEvidence: [{ mediaType: "Document", filename: "evidence.pdf" }, { mediaType: "Image", filename: "evidence.webp" }], relatedAchievements: [{ id: "achievement-1", href: "/achievements/award" }], relatedSkills: [{ id: "skill-1" }], relatedProjects: [{ id: "project-1" }] });
    expect(result.records[1]).toMatchObject({ id: "certificate-2", relatedAchievements: [], relatedSkills: [], relatedProjects: [] });
    expect(JSON.stringify(result.records)).not.toContain("MUST-NOT-LEAK");
    expect(mock.calls.filter((call) => call.kind === "sign")).toHaveLength(6);
    expect(mock.calls.filter((call) => call.kind === "sign").every((call) => call.expires === 300)).toBe(true);
  });

  it("returns an empty archive state for no public certificates and never treats query failures as an empty archive", async () => {
    const empty = createClient((call) => call.kind === "query" && call.table === "certificates" ? response([]) : defaultResponse(call)); setAvailable(empty);
    await expect(getCertificateArchiveState()).resolves.toEqual({ status: "empty" });
    const failed = createClient((call) => call.kind === "query" && call.table === "certificates" ? response(null, { message: "denied" }) : defaultResponse(call)); setAvailable(failed);
    await expect(getCertificateArchiveState()).resolves.toMatchObject({ status: "error" });
  });

  it("returns featured public records only and preserves listing order", async () => {
    const later = { ...publicCertificate, id: "certificate-2", slug: "featured-second", featured: true, sort_order: 3 };
    const ordinary = { ...publicCertificate, id: "certificate-3", slug: "ordinary", featured: false, sort_order: 1 };
    const mock = createClient((call) => call.kind === "query" && call.table === "certificates" ? response([publicCertificate, later, ordinary]) : defaultResponse(call)); setAvailable(mock);
    await expect(getFeaturedCertificates()).resolves.toMatchObject({ status: "ready", records: [{ slug: "public-certificate" }, { slug: "featured-second" }] });
  });

  it("distinguishes a missing or ineligible detail from public-data failures", async () => {
    const privateOnly = createClient((call) => call.kind === "query" && call.table === "certificates" ? response([]) : defaultResponse(call)); setAvailable(privateOnly);
    await expect(getCertificateDetail("private-certificate")).resolves.toEqual({ status: "not_found" });
    await expect(getCertificateBySlug("private-certificate")).resolves.toBeUndefined();
    const failed = createClient((call) => call.kind === "query" && call.table === "certificates" ? response(null, { message: "denied" }) : defaultResponse(call)); setAvailable(failed);
    await expect(getCertificateDetail("public-certificate")).resolves.toMatchObject({ status: "error", message: expect.stringContaining("temporarily unavailable") });
  });

  it("handles missing, ineligible, and signing-failed document results without exposing a URL", async () => {
    const mock = createClient((call) => {
      if (call.kind === "rpc" && call.name === "get_public_certificate_primary_media") return response([{ media_id: "pending", storage_path: "should-not-sign", original_filename: "pending.png", mime_type: "image/png", alt_text: null }]);
      if (call.kind === "rpc" && call.name === "get_public_certificate_evidence") return response(null, { message: "eligibility denied" });
      if (call.kind === "sign") return response(null, { message: "signing denied" });
      return defaultResponse(call);
    }); setAvailable(mock);
    const result = await getPublicCertificates();
    expect(result).toMatchObject({ status: "ready", records: [expect.objectContaining({ media: null, supportingEvidence: [] })] });
    expect(mock.calls.filter((call) => call.kind === "sign")).toHaveLength(1);
  });
});
