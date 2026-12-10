import { beforeEach, describe, expect, it, vi } from "vitest";

const collaborators = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  requireFreshAdminMfa: vi.fn(),
  getAdminSupabaseClient: vi.fn(),
  uploadMedia: vi.fn(),
  deleteMediaFile: vi.fn(),
  createAdminSignedUrl: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: collaborators.revalidatePath }));
vi.mock("@/features/auth/server/access", () => ({ requireAdmin: collaborators.requireAdmin }));
vi.mock("@/features/auth/server/fresh-mfa", () => ({ requireFreshAdminMfa: collaborators.requireFreshAdminMfa }));
vi.mock("@/services/database/server", () => ({ getAdminSupabaseClient: collaborators.getAdminSupabaseClient }));
vi.mock("@/services/storage/server", () => ({
  uploadMedia: collaborators.uploadMedia,
  deleteMediaFile: collaborators.deleteMediaFile,
  createAdminSignedUrl: collaborators.createAdminSignedUrl,
}));

import {
  deleteCertificateAction,
  getCertificateDocumentPreviewAction,
  removeCertificateDocumentAssociationAction,
  saveCertificateAction,
  uploadCertificateDocumentAction,
} from "@/features/certificates/server/actions";

const certificateId = "a1111111-1111-4111-8111-111111111111";
const otherCertificateId = "b2222222-2222-4222-8222-222222222222";
const mediaId = "c3333333-3333-4333-8333-333333333333";
const achievementId = "d4444444-4444-4444-8444-444444444444";
const skillId = "e5555555-5555-4555-8555-555555555555";
const projectId = "f6666666-6666-4666-8666-666666666666";

type Result = { data?: unknown; error?: unknown };
type Call = { table: string; operation: string; payload?: unknown; conditions?: readonly unknown[] };
type Responder = (call: Call) => Result;

function result(data: unknown = null, error: unknown = null): Result { return { data, error }; }

function createClient(responder: Responder = defaultResponse) {
  const calls: Call[] = [];
  const respond = (table: string, operation: string, payload?: unknown, conditions: unknown[] = []) => {
    const call = { table, operation, payload, conditions };
    calls.push(call);
    return responder(call);
  };
  const filter = (table: string, operation: string, payload?: unknown, conditions: unknown[] = []) => {
    const response = () => respond(table, operation, payload, conditions);
    return {
      get data() { return response().data; },
      get error() { return response().error; },
      eq(column: string, value: unknown) { return filter(table, operation, payload, [...conditions, [column, value]]); },
      in(column: string, values: unknown[]) { return Promise.resolve(respond(table, `${operation}-in`, values, [...conditions, [column, values]])); },
      select: (columns: string) => filter(table, operation, columns, conditions),
      maybeSingle: () => Promise.resolve(respond(table, `${operation}-maybeSingle`, payload, conditions)),
      then(resolve: (result: Result) => unknown, reject?: (error: unknown) => unknown) {
        return Promise.resolve(respond(table, operation, payload, conditions)).then(resolve, reject);
      },
    };
  };
  const from = vi.fn((table: string) => ({
    select: (columns: string) => filter(table, "select", columns),
    insert: (payload: unknown) => {
      const immediate = respond(table, "insert", payload);
      return { ...immediate, select: () => ({ single: () => Promise.resolve(respond(table, "insert-single", payload)) }) };
    },
    upsert: (payload: unknown, options: unknown) => Promise.resolve(respond(table, "upsert", { payload, options })),
    update: (payload: unknown) => filter(table, "update", payload),
    delete: () => filter(table, "delete"),
  }));
  return { client: { from }, calls, from };
}

function defaultResponse(call: Call): Result {
  if (call.operation === "select-in") {
    const ids = call.payload as string[];
    return result(ids.map((id) => call.table === "media" ? { id, state: "ready" } : { id }));
  }
  if (call.operation === "select-maybeSingle" && call.table === "certificates") {
    return result(String(call.payload).includes("slug") && !String(call.payload).includes("id,") ? { slug: "new-slug" } : { id: certificateId, slug: "old-slug" });
  }
  if (call.operation === "insert-single" && call.table === "certificates") return result({ id: certificateId });
  if (call.operation === "delete-maybeSingle" && call.table === "certificates") return result({ id: certificateId });
  if (call.operation === "select-maybeSingle" && call.table === "certificate_media") return result(null);
  if (call.operation === "select") return result([]);
  return result();
}

function setAvailable(client: ReturnType<typeof createClient>["client"]) {
  collaborators.getAdminSupabaseClient.mockResolvedValue({ status: "available", client });
}

function validForm(overrides: Record<string, string> = {}) {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    mfa_code: "123456",
    slug: "new-slug", title: "Certificate", issuer: "Issuer", description: "Description",
    issued_on: "2026-01-01", verification: "verified", visibility: "public", publication_state: "published",
    sort_order: "3", credential_reference: "REF", private_notes: "Private note", ...overrides,
  })) form.set(key, value);
  return form;
}

function documentForm(role: "primary" | "evidence" = "evidence") {
  const form = new FormData();
  form.set("certificate_id", certificateId);
  form.set("media_role", role);
  form.set("mfa_code", "123456");
  form.set("document", new File(["document"], "credential.pdf", { type: "application/pdf" }));
  return form;
}

function uploadSuccess() {
  collaborators.uploadMedia.mockResolvedValue({ success: true, media: { id: mediaId, storage_path: "certificates/2026/document.pdf" } });
}

beforeEach(() => {
  collaborators.requireAdmin.mockResolvedValue({ subject: "admin" });
  collaborators.requireFreshAdminMfa.mockReset().mockResolvedValue({
    status: "verified",
    session: { subject: "admin", role: "owner", expiresAt: "" },
  });
  collaborators.uploadMedia.mockReset();
  collaborators.deleteMediaFile.mockReset();
  collaborators.createAdminSignedUrl.mockReset();
  collaborators.revalidatePath.mockReset();
});

describe("certificate server actions", () => {
  it("creates a valid certificate, saves metadata and relationships, then revalidates certificate pages", async () => {
    const mock = createClient(); setAvailable(mock.client);
    const form = validForm(); form.append("achievement_ids", achievementId); form.append("skill_ids", skillId); form.append("project_ids", projectId); form.append("media_ids", mediaId);
    await expect(saveCertificateAction({ status: "idle" }, form)).resolves.toEqual({ status: "success", message: "Certificate created." });
    expect(collaborators.requireFreshAdminMfa).toHaveBeenCalledWith(
      ["123456"],
      "/admin/certificates",
    );
    expect(collaborators.requireFreshAdminMfa.mock.invocationCallOrder[0]).toBeLessThan(
      collaborators.getAdminSupabaseClient.mock.invocationCallOrder[0],
    );
    expect(mock.calls).toContainEqual(expect.objectContaining({ table: "certificates", operation: "insert", payload: expect.objectContaining({ slug: "new-slug" }) }));
    expect(mock.calls).toContainEqual(expect.objectContaining({ table: "certificate_private_metadata", operation: "upsert", payload: expect.objectContaining({ payload: expect.objectContaining({ certificate_id: certificateId, credential_reference: "REF" }) }) }));
    expect(mock.calls.filter((call) => call.table.startsWith("certificate_") && call.operation === "insert").map((call) => call.table)).toEqual(expect.arrayContaining(["certificate_achievements", "certificate_skills", "certificate_projects", "certificate_media"]));
    expect(collaborators.revalidatePath).toHaveBeenCalledWith("/admin/certificates");
    expect(collaborators.revalidatePath).toHaveBeenCalledWith("/admin");
    expect(collaborators.revalidatePath).toHaveBeenCalledWith("/certificates/new-slug");
  });

  it("updates a certificate without rewriting unchanged relationships and invalidates both slugs", async () => {
    const mock = createClient((call) => {
      if (call.table === "certificate_achievements" && call.operation === "select") return result([{ achievement_id: achievementId }]);
      if (call.table === "certificate_skills" && call.operation === "select") return result([{ skill_id: skillId }]);
      if (call.table === "certificate_projects" && call.operation === "select") return result([{ project_id: projectId }]);
      if (call.table === "certificate_media" && call.operation === "select") return result([{ media_id: mediaId }]);
      return defaultResponse(call);
    }); setAvailable(mock.client);
    const form = validForm({ id: certificateId, slug: "renamed-slug" }); form.append("achievement_ids", achievementId); form.append("skill_ids", skillId); form.append("project_ids", projectId); form.append("media_ids", mediaId);
    await expect(saveCertificateAction({ status: "idle" }, form)).resolves.toEqual({ status: "success", message: "Certificate updated." });
    expect(mock.calls.filter((call) => call.operation === "insert" && call.table.startsWith("certificate_"))).toHaveLength(0);
    expect(mock.calls.filter((call) => call.operation.startsWith("delete") && call.table.startsWith("certificate_"))).toHaveLength(0);
    expect(collaborators.revalidatePath).toHaveBeenCalledWith("/certificates/old-slug");
    expect(collaborators.revalidatePath).toHaveBeenCalledWith("/certificates/renamed-slug");
  });

  it("rejects invalid validation states before database access", async () => {
    const mock = createClient(); setAvailable(mock.client);
    await expect(saveCertificateAction({ status: "idle" }, new FormData())).resolves.toMatchObject({ status: "invalid", message: "Review the highlighted certificate fields." });
    expect(mock.from).not.toHaveBeenCalled();
  });

  it("rejects duplicate relationship ids and unverified public publication", async () => {
    const mock = createClient(); setAvailable(mock.client);
    const duplicate = validForm(); duplicate.append("achievement_ids", achievementId); duplicate.append("achievement_ids", achievementId);
    await expect(saveCertificateAction({ status: "idle" }, duplicate)).resolves.toMatchObject({ status: "invalid" });
    const unverified = validForm({ verification: "pending_verification" });
    await expect(saveCertificateAction({ status: "idle" }, unverified)).resolves.toMatchObject({ status: "invalid" });
    expect(mock.from).not.toHaveBeenCalled();
  });

  it("returns unavailable before relationship validation when the database is unavailable", async () => {
    collaborators.getAdminSupabaseClient.mockResolvedValue({ status: "unavailable" });
    await expect(saveCertificateAction({ status: "idle" }, validForm())).resolves.toMatchObject({ status: "unavailable" });
  });

  it("reports certificate creation and update write failures", async () => {
    const creation = createClient((call) => call.table === "certificates" && call.operation === "insert-single" ? result(null, { message: "insert denied" }) : defaultResponse(call)); setAvailable(creation.client);
    await expect(saveCertificateAction({ status: "idle" }, validForm())).resolves.toMatchObject({ status: "error", message: expect.stringContaining("could not be created") });
    const update = createClient((call) => call.table === "certificates" && call.operation === "update" ? result(null, { message: "update denied" }) : defaultResponse(call)); setAvailable(update.client);
    await expect(saveCertificateAction({ status: "idle" }, validForm({ id: certificateId }))).resolves.toMatchObject({ status: "error", message: expect.stringContaining("could not be updated") });
  });

  it("returns a partial-save error and revalidates when private metadata fails", async () => {
    const mock = createClient((call) => call.table === "certificate_private_metadata" && call.operation === "upsert" ? result(null, { message: "denied" }) : defaultResponse(call)); setAvailable(mock.client);
    await expect(saveCertificateAction({ status: "idle" }, validForm())).resolves.toMatchObject({ status: "error", message: expect.stringContaining("private metadata") });
    expect(collaborators.revalidatePath).toHaveBeenCalledWith("/certificates/new-slug");
  });

  it("reports relationship synchronization failure after core and metadata persistence", async () => {
    const mock = createClient((call) => call.table === "certificate_skills" && call.operation === "insert" ? result(null, { message: "denied" }) : defaultResponse(call)); setAvailable(mock.client);
    const form = validForm(); form.append("skill_ids", skillId);
    await expect(saveCertificateAction({ status: "idle" }, form)).resolves.toMatchObject({ status: "error", message: expect.stringContaining("partially updated") });
    expect(collaborators.revalidatePath).toHaveBeenCalled();
  });

  it.each([
    ["save", () => saveCertificateAction({ status: "idle" }, validForm())],
    ["upload", () => uploadCertificateDocumentAction(documentForm())],
    ["remove", () => removeCertificateDocumentAssociationAction(certificateId, mediaId, "123456")],
    ["preview", () => getCertificateDocumentPreviewAction(certificateId, mediaId)],
  ])("prevents database and storage access when %s authorization rejects", async (_action, invoke) => {
    const mock = createClient(); setAvailable(mock.client);
    if (_action === "preview") collaborators.requireAdmin.mockRejectedValue(new Error("denied"));
    else collaborators.requireFreshAdminMfa.mockRejectedValue(new Error("denied"));
    await expect(invoke()).rejects.toThrow("denied");
    expect(mock.from).not.toHaveBeenCalled(); expect(collaborators.uploadMedia).not.toHaveBeenCalled();
  });

  it("rejects an invalid document request before database or storage access", async () => {
    const mock = createClient(); setAvailable(mock.client);
    await expect(uploadCertificateDocumentAction(new FormData())).resolves.toEqual({ success: false, message: "Choose a certificate, a document role, and a non-empty file." });
    expect(mock.from).not.toHaveBeenCalled(); expect(collaborators.uploadMedia).not.toHaveBeenCalled();
  });

  it.each([
    ["invalid code", { status: "invalid", message: "Code expired." }],
    ["missing verified factor", { status: "unavailable", message: "No verified TOTP." }],
    ["failed challenge", { status: "error", message: "Challenge failed." }],
  ])("blocks certificate save, document upload, association removal, and deletion after %s", async (_reason, failure) => {
    const mock = createClient();
    setAvailable(mock.client);
    collaborators.requireFreshAdminMfa.mockResolvedValue(failure);

    await expect(saveCertificateAction({ status: "idle" }, validForm())).resolves.toMatchObject({
      status: failure.status,
    });
    await expect(uploadCertificateDocumentAction(documentForm())).resolves.toEqual({
      success: false,
      message: failure.message,
    });
    await expect(
      removeCertificateDocumentAssociationAction(certificateId, mediaId, "123456"),
    ).resolves.toEqual({ success: false, message: failure.message });
    await expect(deleteCertificateAction(certificateId, "123456")).resolves.toMatchObject({
      status: failure.status,
    });
    expect(mock.from).not.toHaveBeenCalled();
    expect(collaborators.uploadMedia).not.toHaveBeenCalled();
    expect(collaborators.deleteMediaFile).not.toHaveBeenCalled();
  });

  it("deletes only after checking all certificate relationships and preserves linked media", async () => {
    const mock = createClient((call) =>
      call.table === "certificates" && call.operation === "delete-maybeSingle"
        ? result({ id: certificateId })
        : defaultResponse(call),
    );
    setAvailable(mock.client);

    await expect(deleteCertificateAction(certificateId, "123456")).resolves.toMatchObject({
      status: "success",
      message: expect.stringContaining("media files remain"),
    });
    expect(
      mock.calls
        .filter((call) => call.operation === "select" || call.operation === "select-maybeSingle")
        .map((call) => call.table),
    ).toEqual(expect.arrayContaining([
      "certificates",
      "certificate_private_metadata",
      "certificate_achievements",
      "certificate_skills",
      "certificate_projects",
      "certificate_media",
      "timeline_events",
    ]));
    expect(mock.calls.some((call) => call.table === "media" && call.operation.startsWith("delete"))).toBe(false);
    expect(collaborators.deleteMediaFile).not.toHaveBeenCalled();
    expect(collaborators.revalidatePath).toHaveBeenCalledWith("/admin/certificates");
  });

  it("blocks deletion when timeline references exist or relationship inspection fails", async () => {
    const timeline = createClient((call) =>
      call.table === "timeline_events"
        ? result([{ id: "timeline-1" }])
        : defaultResponse(call),
    );
    setAvailable(timeline.client);
    await expect(deleteCertificateAction(certificateId, "123456")).resolves.toMatchObject({
      status: "error",
      message: expect.stringContaining("timeline entries"),
    });
    expect(timeline.calls.some((call) => call.operation.startsWith("delete"))).toBe(false);

    const failed = createClient((call) =>
      call.table === "certificate_media" && call.operation === "select"
        ? result(null, { message: "denied" })
        : defaultResponse(call),
    );
    setAvailable(failed.client);
    await expect(deleteCertificateAction(certificateId, "123456")).resolves.toMatchObject({
      status: "error",
      message: expect.stringContaining("could not be checked"),
    });
    expect(failed.calls.some((call) => call.operation.startsWith("delete"))).toBe(false);
  });

  it("uploads and links supporting evidence, preserving existing relationships", async () => {
    const mock = createClient(); setAvailable(mock.client); uploadSuccess();
    await expect(uploadCertificateDocumentAction(documentForm("evidence"))).resolves.toMatchObject({ success: true, mediaId });
    expect(collaborators.uploadMedia).toHaveBeenCalledWith(expect.objectContaining({ folder: "certificates", visibility: "public", state: "ready" }));
    expect(mock.calls).toContainEqual(expect.objectContaining({ table: "certificate_media", operation: "insert", payload: expect.objectContaining({ certificate_id: certificateId, media_id: mediaId, media_role: "evidence" }) }));
    expect(collaborators.revalidatePath).toHaveBeenCalledWith("/certificates/new-slug");
  });

  it("surfaces a storage upload failure without attempting a relationship insert", async () => {
    const mock = createClient(); setAvailable(mock.client); collaborators.uploadMedia.mockResolvedValue({ success: false, error: "Storage upload failed: denied" });
    await expect(uploadCertificateDocumentAction(documentForm())).resolves.toEqual({ success: false, message: "Storage upload failed: denied" });
    expect(mock.calls.some((call) => call.table === "certificate_media" && call.operation === "insert")).toBe(false);
  });

  it("demotes a previous primary before linking a replacement primary", async () => {
    const mock = createClient((call) => call.table === "certificate_media" && call.operation === "select-maybeSingle" ? result({ media_id: "previous-media" }) : defaultResponse(call)); setAvailable(mock.client); uploadSuccess();
    await expect(uploadCertificateDocumentAction(documentForm("primary"))).resolves.toMatchObject({ success: true, mediaId });
    const demotion = mock.calls.findIndex((call) => call.table === "certificate_media" && call.operation === "update");
    const link = mock.calls.findIndex((call) => call.table === "certificate_media" && call.operation === "insert");
    expect(demotion).toBeGreaterThan(-1); expect(link).toBeGreaterThan(demotion);
  });

  it("cleans up a stored upload when evidence linking fails and reports cleanup failure", async () => {
    const mock = createClient((call) => call.table === "certificate_media" && call.operation === "insert" ? result(null, { message: "link denied" }) : defaultResponse(call)); setAvailable(mock.client); uploadSuccess(); collaborators.deleteMediaFile.mockResolvedValue({ success: false });
    await expect(uploadCertificateDocumentAction(documentForm())).resolves.toMatchObject({ success: false, message: expect.stringContaining("Cleanup also failed; investigate storage path") });
    expect(collaborators.deleteMediaFile).toHaveBeenCalledWith(mediaId);
  });

  it("removes only a document association and leaves the stored media object untouched", async () => {
    const mock = createClient(); setAvailable(mock.client);
    await expect(removeCertificateDocumentAssociationAction(certificateId, mediaId, "123456")).resolves.toMatchObject({ success: true, message: expect.stringContaining("stored media object was preserved") });
    expect(mock.calls).toContainEqual(expect.objectContaining({ table: "certificate_media", operation: "delete" }));
    expect(collaborators.deleteMediaFile).not.toHaveBeenCalled();
  });

  it("treats a successful zero-row relationship delete as a storage-preserving no-op", async () => {
    const mock = createClient((call) => call.table === "certificate_media" && call.operation === "delete" ? result([]) : defaultResponse(call)); setAvailable(mock.client);
    await expect(removeCertificateDocumentAssociationAction(certificateId, mediaId, "123456")).resolves.toMatchObject({ success: true, message: expect.stringContaining("stored media object was preserved") });
    expect(collaborators.deleteMediaFile).not.toHaveBeenCalled();
  });

  it("returns removal errors without deleting underlying storage", async () => {
    const mock = createClient((call) => call.table === "certificate_media" && call.operation === "delete" ? result(null, { message: "denied" }) : defaultResponse(call)); setAvailable(mock.client);
    await expect(removeCertificateDocumentAssociationAction(certificateId, mediaId, "123456")).resolves.toMatchObject({ success: false, message: expect.stringContaining("left untouched") });
    expect(collaborators.deleteMediaFile).not.toHaveBeenCalled();
  });

  it("creates a protected preview only for the requested certificate relationship", async () => {
    const mock = createClient((call) => call.table === "certificate_media" && call.operation === "select-maybeSingle" ? result({ media: { storage_path: "certificates/2026/document.pdf" } }) : defaultResponse(call)); setAvailable(mock.client); collaborators.createAdminSignedUrl.mockResolvedValue({ success: true, signedUrl: "https://signed.test/document", expiresAt: 123 });
    await expect(getCertificateDocumentPreviewAction(certificateId, mediaId)).resolves.toEqual({ success: true, message: "Preview URL generated; it expires in 15 minutes.", signedUrl: "https://signed.test/document", expiresAt: 123 });
    expect(collaborators.createAdminSignedUrl).toHaveBeenCalledWith("certificates/2026/document.pdf", 900);
  });

  it("rejects absent or wrong preview associations and surfaces signing failures", async () => {
    const missing = createClient(); setAvailable(missing.client);
    await expect(getCertificateDocumentPreviewAction(certificateId, mediaId)).resolves.toMatchObject({ success: false, message: expect.stringContaining("not linked") });
    expect(collaborators.createAdminSignedUrl).not.toHaveBeenCalled();
    const linked = createClient((call) => call.table === "certificate_media" && call.operation === "select-maybeSingle" ? result({ media: { storage_path: "certificates/2026/document.pdf" } }) : defaultResponse(call)); setAvailable(linked.client); collaborators.createAdminSignedUrl.mockResolvedValue({ success: false, error: "signing denied" });
    await expect(getCertificateDocumentPreviewAction(otherCertificateId, mediaId)).resolves.toEqual({ success: false, message: "signing denied" });
  });
});
