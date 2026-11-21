import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
  MAX_FILE_SIZE,
  STORAGE_BUCKET,
  createAdminSignedUrl,
  deleteMediaFile,
  detectMimeType,
  generateStoragePath,
  sanitizeFilename,
  uploadMedia,
  validateUploadBuffer,
} from "@/services/storage/server";

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const WEBP = Buffer.concat([
  Buffer.from("RIFF"),
  Buffer.from([0x24, 0x00, 0x00, 0x00]),
  Buffer.from("WEBP"),
  Buffer.from("VP8 "),
]);
const PDF = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n");
const mediaId = "a1111111-1111-4111-8111-111111111111";

type StorageOptions = {
  upload?: () => Promise<{ error: { message: string } | null }>;
  remove?: () => Promise<{ error: { message: string } | null }>;
  createSignedUrl?: () => Promise<{ data: { signedUrl?: string } | null; error: { message: string } | null }>;
};

function createStorageBucket(options: StorageOptions = {}) {
  return {
    upload: vi.fn(options.upload ?? (async () => ({ error: null }))),
    remove: vi.fn(options.remove ?? (async () => ({ error: null }))),
    createSignedUrl: vi.fn(options.createSignedUrl ?? (async () => ({ data: { signedUrl: "https://signed.test/document" }, error: null }))),
  };
}

function firstUploadCall(bucket: ReturnType<typeof createStorageBucket>) {
  const calls = bucket.upload.mock.calls as unknown as [
    string,
    Buffer,
    { contentType: string; cacheControl: string; upsert: boolean },
  ][];
  const call = calls[0];
  if (!call) throw new Error("Expected the Storage upload mock to be called.");
  return call;
}

function createAvailableClient(options: {
  bucket?: ReturnType<typeof createStorageBucket>;
  insertResult?: { data: unknown; error: { message: string } | null };
  selectResult?: { data: { id: string; storage_path: string } | null; error: { message: string } | null };
  deleteResult?: { error: { message: string } | null };
} = {}) {
  const bucket = options.bucket ?? createStorageBucket();
  const insert = vi.fn(() => ({
    select: vi.fn(() => ({
      single: vi.fn(async () => options.insertResult ?? { data: { id: mediaId }, error: null }),
    })),
  }));
  const select = vi.fn(() => ({
    eq: vi.fn(() => ({
      maybeSingle: vi.fn(async () => options.selectResult ?? { data: { id: mediaId, storage_path: "certificates/2026/existing.pdf" }, error: null }),
    })),
  }));
  const removeMetadata = vi.fn(() => ({
    eq: vi.fn(async () => options.deleteResult ?? { error: null }),
  }));
  const table = { insert, select, delete: removeMetadata };
  const client = {
    storage: { from: vi.fn(() => bucket) },
    from: vi.fn(() => table),
  };

  return { bucket, client, insert, select, removeMetadata };
}

function setAvailableDatabase(client: ReturnType<typeof createAvailableClient>["client"]) {
  collaborators.getAdminSupabaseClient.mockResolvedValue({ status: "available", client });
}

beforeEach(() => {
  collaborators.requireAdmin.mockResolvedValue({ subject: "admin-subject" });
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-21T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("storage format helpers", () => {
  it("detects each supported MIME signature", () => {
    expect(detectMimeType(JPEG)).toBe("image/jpeg");
    expect(detectMimeType(PNG)).toBe("image/png");
    expect(detectMimeType(WEBP)).toBe("image/webp");
    expect(detectMimeType(PDF)).toBe("application/pdf");
  });

  it("rejects invalid or unsupported signatures", () => {
    expect(detectMimeType(Buffer.from("<html>not media</html>"))).toBeNull();
    expect(detectMimeType(Buffer.from([0x50, 0x4b, 0x03, 0x04]))).toBeNull();
    expect(detectMimeType(Buffer.alloc(0))).toBeNull();
  });

  it("sanitizes normal, special-character, unsafe, and malformed filenames", () => {
    expect(sanitizeFilename("credential.pdf", "application/pdf")).toBe("credential.pdf");
    expect(sanitizeFilename("My Certificate (final).png", "image/png")).toBe("My_Certificate__final_.png");
    expect(sanitizeFilename("../../private/secret.png", "image/png")).toBe("secret.png");
    expect(sanitizeFilename("...", "application/pdf")).toBe("upload.pdf");
    expect(sanitizeFilename("", "image/jpeg")).toBe("upload.jpg");
  });

  it("validates supported buffers and rejects mismatches, unsupported files, empty files, and oversized files", () => {
    expect(validateUploadBuffer(PDF, "credential.pdf", "application/pdf")).toMatchObject({
      valid: true,
      mimeType: "application/pdf",
      mediaType: "document",
      sanitizedFilename: "credential.pdf",
    });
    expect(validateUploadBuffer(PNG, "credential.png", "image/jpeg")).toMatchObject({ valid: false, error: expect.stringMatching(/MIME type mismatch/) });
    expect(validateUploadBuffer(Buffer.from("plain text"), "document.txt")).toMatchObject({ valid: false, error: expect.stringMatching(/Unsupported/) });
    expect(validateUploadBuffer(Buffer.alloc(0), "empty.pdf")).toMatchObject({ valid: false, error: "File is empty." });
    expect(validateUploadBuffer(Buffer.alloc(MAX_FILE_SIZE + 1), "large.png", "image/png")).toMatchObject({ valid: false, error: expect.stringMatching(/10 MiB/) });
  });

  it("creates UUID-based paths in allowed folders and falls back for disallowed folders", () => {
    expect(generateStoragePath("certificates", "application/pdf")).toMatch(/^certificates\/2026\/[0-9a-f-]{36}\.pdf$/);
    expect(generateStoragePath("gallery", "image/webp")).toMatch(/^gallery\/2026\/[0-9a-f-]{36}\.webp$/);
    expect(generateStoragePath("unsafe" as never, "image/png")).toMatch(/^general\/2026\/[0-9a-f-]{36}\.png$/);
  });
});

describe("uploadMedia", () => {
  it("requires admin authorization before accessing the database", async () => {
    collaborators.requireAdmin.mockRejectedValueOnce(new Error("denied"));

    await expect(uploadMedia({ fileBuffer: PNG, originalFilename: "certificate.png" })).rejects.toThrow("denied");
    expect(collaborators.getAdminSupabaseClient).not.toHaveBeenCalled();
  });

  it("uploads to Storage and inserts normalized metadata on success", async () => {
    const mock = createAvailableClient();
    setAvailableDatabase(mock.client);

    const result = await uploadMedia({
      fileBuffer: PNG,
      originalFilename: "Certificate Final!.png",
      declaredMimeType: "image/png",
      folder: "certificates",
      altText: "  Certificate preview  ",
      visibility: "public",
      state: "ready",
    });

    expect(result).toEqual({ success: true, media: { id: mediaId } });
    expect(mock.client.storage.from).toHaveBeenCalledWith(STORAGE_BUCKET);
    const [storagePath, uploadedBuffer, options] = firstUploadCall(mock.bucket);
    expect(storagePath).toMatch(/^certificates\/2026\/[0-9a-f-]{36}\.png$/);
    expect(uploadedBuffer).toBe(PNG);
    expect(options).toEqual({ contentType: "image/png", cacheControl: "3600", upsert: false });
    expect(mock.insert).toHaveBeenCalledWith(expect.objectContaining({
      storage_bucket: STORAGE_BUCKET,
      storage_path: storagePath,
      original_filename: "Certificate_Final_.png",
      media_type: "image",
      mime_type: "image/png",
      alt_text: "Certificate preview",
      uploaded_by: "admin-subject",
    }));
  });

  it("returns the Storage error without creating metadata", async () => {
    const mock = createAvailableClient({
      bucket: createStorageBucket({ upload: async () => ({ error: { message: "bucket unavailable" } }) }),
    });
    setAvailableDatabase(mock.client);

    await expect(uploadMedia({ fileBuffer: PNG, originalFilename: "certificate.png" })).resolves.toEqual({
      success: false,
      error: "Storage upload failed: bucket unavailable",
    });
    expect(mock.insert).not.toHaveBeenCalled();
  });

  it("removes an uploaded object when metadata insertion fails", async () => {
    const mock = createAvailableClient({
      insertResult: { data: null, error: { message: "metadata rejected" } },
    });
    setAvailableDatabase(mock.client);

    const result = await uploadMedia({ fileBuffer: PDF, originalFilename: "certificate.pdf" });

    expect(result).toMatchObject({ success: false, error: expect.stringMatching(/metadata rejected.*rolled back/) });
    expect(mock.bucket.remove).toHaveBeenCalledWith([firstUploadCall(mock.bucket)[0]]);
  });

  it("reports cleanup failures with the orphaned storage path", async () => {
    const mock = createAvailableClient({
      insertResult: { data: null, error: { message: "metadata rejected" } },
      bucket: createStorageBucket({ remove: async () => ({ error: { message: "cleanup denied" } }) }),
    });
    setAvailableDatabase(mock.client);

    const result = await uploadMedia({ fileBuffer: PDF, originalFilename: "certificate.pdf" });
    const storagePath = firstUploadCall(mock.bucket)[0];

    expect(result).toEqual({
      success: false,
      error: expect.stringContaining(storagePath),
    });
    expect(result).toMatchObject({ error: expect.stringMatching(/cleanup denied.*Manual storage cleanup/) });
  });

  it("reports thrown cleanup failures with the orphaned storage path", async () => {
    const mock = createAvailableClient({
      insertResult: { data: null, error: { message: "metadata rejected" } },
      bucket: createStorageBucket({ remove: async () => { throw new Error("cleanup socket closed"); } }),
    });
    setAvailableDatabase(mock.client);

    const result = await uploadMedia({ fileBuffer: PDF, originalFilename: "certificate.pdf" });
    const storagePath = firstUploadCall(mock.bucket)[0];

    expect(result).toMatchObject({
      success: false,
      error: expect.stringMatching(new RegExp(`${storagePath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}.*cleanup socket closed`)),
    });
  });

  it("returns unavailable without calling Storage", async () => {
    collaborators.getAdminSupabaseClient.mockResolvedValue({ status: "unavailable" });

    await expect(uploadMedia({ fileBuffer: PNG, originalFilename: "certificate.png" })).resolves.toEqual({
      success: false,
      error: "Database or admin credentials are unavailable.",
    });
  });
});

describe("deleteMediaFile", () => {
  it("requires admin authorization before accessing the database", async () => {
    collaborators.requireAdmin.mockRejectedValueOnce(new Error("denied"));

    await expect(deleteMediaFile(mediaId)).rejects.toThrow("denied");
    expect(collaborators.getAdminSupabaseClient).not.toHaveBeenCalled();
  });

  it("deletes metadata before removing the corresponding Storage object", async () => {
    const mock = createAvailableClient({
      selectResult: { data: { id: mediaId, storage_path: "certificates/2026/existing.pdf" }, error: null },
    });
    setAvailableDatabase(mock.client);

    await expect(deleteMediaFile(mediaId)).resolves.toEqual({ success: true, storagePath: "certificates/2026/existing.pdf" });
    expect(mock.removeMetadata).toHaveBeenCalled();
    expect(mock.bucket.remove).toHaveBeenCalledWith(["certificates/2026/existing.pdf"]);
  });

  it("keeps Storage untouched when metadata deletion fails", async () => {
    const mock = createAvailableClient({
      deleteResult: { error: { message: "foreign key constraint" } },
    });
    setAvailableDatabase(mock.client);

    await expect(deleteMediaFile(mediaId)).resolves.toMatchObject({
      success: false,
      error: expect.stringMatching(/foreign key constraint/),
      storagePath: "certificates/2026/existing.pdf",
    });
    expect(mock.bucket.remove).not.toHaveBeenCalled();
  });

  it("reports a Storage deletion failure with the orphaned path", async () => {
    const mock = createAvailableClient({
      bucket: createStorageBucket({ remove: async () => ({ error: { message: "storage 403" } }) }),
    });
    setAvailableDatabase(mock.client);

    await expect(deleteMediaFile(mediaId)).resolves.toMatchObject({
      success: false,
      error: expect.stringMatching(/storage 403.*Manual storage cleanup/),
      storagePath: "certificates/2026/existing.pdf",
    });
  });

  it("returns unavailable without querying metadata", async () => {
    collaborators.getAdminSupabaseClient.mockResolvedValue({ status: "unavailable" });

    await expect(deleteMediaFile(mediaId)).resolves.toEqual({
      success: false,
      error: "Database or admin credentials are unavailable.",
    });
  });
});

describe("createAdminSignedUrl", () => {
  it("requires admin authorization before accessing the database", async () => {
    collaborators.requireAdmin.mockRejectedValueOnce(new Error("denied"));

    await expect(createAdminSignedUrl("certificates/2026/document.pdf")).rejects.toThrow("denied");
    expect(collaborators.getAdminSupabaseClient).not.toHaveBeenCalled();
  });

  it("creates a signed URL with the requested expiration and deterministic expiry time", async () => {
    const mock = createAvailableClient();
    setAvailableDatabase(mock.client);

    await expect(createAdminSignedUrl("certificates/2026/document.pdf", 900)).resolves.toEqual({
      success: true,
      signedUrl: "https://signed.test/document",
      expiresAt: 1795263300,
    });
    expect(mock.bucket.createSignedUrl).toHaveBeenCalledWith("certificates/2026/document.pdf", 900);
  });

  it("clamps signed URL expiration to the supported minimum and maximum", async () => {
    const mock = createAvailableClient();
    setAvailableDatabase(mock.client);

    await createAdminSignedUrl("certificates/2026/min.pdf", 10);
    await createAdminSignedUrl("certificates/2026/max.pdf", 1000000);

    expect(mock.bucket.createSignedUrl).toHaveBeenNthCalledWith(1, "certificates/2026/min.pdf", 60);
    expect(mock.bucket.createSignedUrl).toHaveBeenNthCalledWith(2, "certificates/2026/max.pdf", 86400);
  });

  it("returns unavailable and Storage-signing failures without a URL", async () => {
    collaborators.getAdminSupabaseClient.mockResolvedValueOnce({ status: "unavailable" });
    await expect(createAdminSignedUrl("certificates/2026/document.pdf")).resolves.toEqual({
      success: false,
      error: "Database or admin credentials are unavailable.",
    });

    const mock = createAvailableClient({
      bucket: createStorageBucket({ createSignedUrl: async () => ({ data: null, error: { message: "signing denied" } }) }),
    });
    setAvailableDatabase(mock.client);
    await expect(createAdminSignedUrl("certificates/2026/document.pdf")).resolves.toEqual({
      success: false,
      error: "Failed to generate signed URL.",
    });
  });
});
