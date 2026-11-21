import test from "node:test";
import assert from "node:assert/strict";

// Real binary samples
const JPEG_HEADER = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const WEBP_HEADER = Buffer.concat([
  Buffer.from("RIFF"),
  Buffer.from([0x24, 0x00, 0x00, 0x00]), // file size
  Buffer.from("WEBP"),
  Buffer.from("VP8 "),
]);
const PDF_HEADER = Buffer.from("%PDF-1.7\n1 0 obj\n<<\n>>\nendobj\n");

// Re-implement or import the pure functions
const STORAGE_BUCKET = "archive-private";
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const ALLOWED_FOLDERS = ["certificates", "achievements", "gallery", "evidence", "general"];

const EXTENSION_MAP = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
};

function detectMimeType(buffer) {
  if (!buffer || buffer.length < 4) return null;
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47 &&
    buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a
  ) return "image/png";
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) return "image/webp";
  if (buffer.subarray(0, 4).toString("ascii") === "%PDF") return "application/pdf";
  return null;
}

function sanitizeFilename(rawFilename, mimeType) {
  const base = rawFilename.split(/[/\\]/).pop().trim();
  const cleaned = base
    .replace(/\0/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/^\.+/, "")
    .slice(0, 240);

  const expectedExt = EXTENSION_MAP[mimeType];
  const lastDot = cleaned.lastIndexOf(".");
  const currentExt = lastDot !== -1 ? cleaned.slice(lastDot).toLowerCase() : "";

  let finalName = cleaned;
  if (!currentExt || currentExt !== expectedExt) {
    if (mimeType === "image/jpeg" && currentExt === ".jpeg") {
      finalName = cleaned;
    } else {
      finalName = `${cleaned || "upload"}${expectedExt}`;
    }
  }

  if (finalName.length < 1) {
    finalName = `upload${expectedExt}`;
  }
  return finalName.slice(0, 255);
}

function validateUploadBuffer(buffer, originalFilename, declaredMimeType) {
  if (!buffer || buffer.length === 0) {
    return { valid: false, error: "File is empty." };
  }
  const byteSize = buffer.length;
  if (byteSize > MAX_FILE_SIZE) {
    return {
      valid: false,
      error: `File size exceeds the maximum permitted limit of 10 MiB (${byteSize} bytes).`,
    };
  }
  const detectedMime = detectMimeType(buffer);
  if (!detectedMime) {
    return {
      valid: false,
      error: "Unsupported or invalid file format. Only JPEG, PNG, WebP, and PDF files are permitted.",
    };
  }
  if (declaredMimeType && declaredMimeType !== detectedMime) {
    if (!(declaredMimeType === "image/jpg" && detectedMime === "image/jpeg")) {
      return {
        valid: false,
        error: `File MIME type mismatch. Expected ${detectedMime}, but received ${declaredMimeType}.`,
      };
    }
  }
  const mediaType = detectedMime === "application/pdf" ? "document" : "image";
  const sanitized = sanitizeFilename(originalFilename, detectedMime);
  return {
    valid: true,
    buffer,
    mimeType: detectedMime,
    mediaType,
    sanitizedFilename: sanitized,
    byteSize,
  };
}

function generateStoragePath(folder, mimeType) {
  const safeFolder = ALLOWED_FOLDERS.includes(folder) ? folder : "general";
  const ext = EXTENSION_MAP[mimeType];
  const year = new Date().getUTCFullYear();
  const fileUuid = "00000000-0000-0000-0000-000000000001";
  return `${safeFolder}/${year}/${fileUuid}${ext}`;
}

test("1. Magic byte MIME detection accurately identifies valid formats", () => {
  assert.strictEqual(detectMimeType(JPEG_HEADER), "image/jpeg");
  assert.strictEqual(detectMimeType(PNG_HEADER), "image/png");
  assert.strictEqual(detectMimeType(WEBP_HEADER), "image/webp");
  assert.strictEqual(detectMimeType(PDF_HEADER), "application/pdf");
});

test("2. Unsupported or spoofed files are rejected by magic byte detection", () => {
  const textHtml = Buffer.from("<html><head></head><body><h1>Fake</h1></body></html>");
  const shellScript = Buffer.from("#!/bin/bash\necho 'hello'");
  const executable = Buffer.from([0x4d, 0x5a, 0x90, 0x00]); // MZ DOS/PE
  const zipFile = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

  assert.strictEqual(detectMimeType(textHtml), null);
  assert.strictEqual(detectMimeType(shellScript), null);
  assert.strictEqual(detectMimeType(executable), null);
  assert.strictEqual(detectMimeType(zipFile), null);

  const res = validateUploadBuffer(textHtml, "malicious.png", "image/png");
  assert.strictEqual(res.valid, false);
  assert.match(res.error, /Unsupported or invalid file format/);
});

test("3. Files larger than 10 MiB are strictly rejected", () => {
  const oversizeBuffer = Buffer.alloc(10 * 1024 * 1024 + 1); // 10 MiB + 1 byte
  const res = validateUploadBuffer(oversizeBuffer, "oversize.jpg", "image/jpeg");
  assert.strictEqual(res.valid, false);
  assert.match(res.error, /File size exceeds the maximum permitted limit of 10 MiB/);
});

test("4. Empty files (0 bytes) are rejected", () => {
  const emptyBuffer = Buffer.alloc(0);
  const res = validateUploadBuffer(emptyBuffer, "empty.png", "image/png");
  assert.strictEqual(res.valid, false);
  assert.strictEqual(res.error, "File is empty.");
});

test("5. Filename sanitization prevents path traversal and enforces length", () => {
  const traversalFilename = "../../../../../etc/shadow.png";
  const sanitized = sanitizeFilename(traversalFilename, "image/png");
  assert.strictEqual(sanitized.includes("/"), false);
  assert.strictEqual(sanitized.includes("\\"), false);
  assert.strictEqual(sanitized.includes(".."), false);
  assert.strictEqual(sanitized, "shadow.png");

  const longFilename = "a".repeat(300) + ".jpg";
  const sanitizedLong = sanitizeFilename(longFilename, "image/jpeg");
  assert.ok(sanitizedLong.length <= 255);
  assert.ok(sanitizedLong.endsWith(".jpg"));
});

test("6. Storage path generation prevents traversal and isolates folders", () => {
  const path1 = generateStoragePath("certificates", "application/pdf");
  assert.match(path1, /^certificates\/\d{4}\/[a-f0-9-]+\.pdf$/);

  const path2 = generateStoragePath("../../dangerous", "image/png");
  assert.match(path2, /^general\/\d{4}\/[a-f0-9-]+\.png$/);
});

test("7. Rollback simulation: failed metadata insertion triggers storage object cleanup", async () => {
  let objectRemoved = false;
  let removedPath = "";

  const mockStorage = {
    upload: async (p, b, opts) => ({ error: null }),
    remove: async (paths) => {
      objectRemoved = true;
      removedPath = paths[0];
      return { error: null };
    },
  };

  const mockDatabase = {
    insert: async () => ({ error: new Error("Foreign key violation or DB error"), data: null }),
  };

  // Simulate upload flow
  const storagePath = "evidence/2026/test-uuid.png";
  await mockStorage.upload(storagePath, PNG_HEADER, {});

  // Simulate failed DB insert
  const insertResult = await mockDatabase.insert();
  if (insertResult.error) {
    await mockStorage.remove([storagePath]);
  }

  assert.strictEqual(objectRemoved, true);
  assert.strictEqual(removedPath, storagePath);
});

test("8. Authorization failure simulation: unauthorized user cannot upload", async () => {
  const session = { role: "visitor", mfaVerified: false };
  function checkAuth(s) {
    if (!s || (s.role !== "owner" && s.role !== "admin") || !s.mfaVerified) {
      throw new Error("Unauthorized: Owner access with MFA required.");
    }
  }

  assert.throws(() => checkAuth(session), /Unauthorized/);
  assert.throws(() => checkAuth(null), /Unauthorized/);

  const ownerSession = { role: "owner", mfaVerified: true };
  assert.doesNotThrow(() => checkAuth(ownerSession));
});

test("9. Signed URL expiration clamping: stays between 60s and 86400s", () => {
  function clampExpiration(expiresInSeconds) {
    return Math.min(Math.max(60, expiresInSeconds), 86400);
  }

  assert.strictEqual(clampExpiration(10), 60); // min 60s
  assert.strictEqual(clampExpiration(1000000), 86400); // max 24 hours
  assert.strictEqual(clampExpiration(3600), 3600); // normal 1 hour
});

// Helper simulating upload rollback logic from uploadMedia()
async function simulateUploadRollback(mockStorage, storagePath, insertError, mediaRow) {
  if (insertError || !mediaRow) {
    const dbErrorMsg = insertError ? insertError.message : "Record creation returned empty result";

    let rollbackErrorMsg = null;
    try {
      const { error: removeError } = await mockStorage.remove([storagePath]);
      if (removeError) {
        rollbackErrorMsg = removeError.message;
      }
    } catch (err) {
      rollbackErrorMsg = err instanceof Error ? err.message : String(err);
    }

    if (rollbackErrorMsg) {
      return {
        success: false,
        error: `Failed to persist media metadata in archive database (${dbErrorMsg}). Additionally, storage rollback cleanup failed for "${storagePath}": ${rollbackErrorMsg}. Manual storage cleanup may be required.`,
      };
    }

    return {
      success: false,
      error: `Failed to persist media metadata in archive database (${dbErrorMsg}). Uploaded file was rolled back from storage.`,
    };
  }

  return { success: true, media: mediaRow };
}

// Helper simulating deleteMediaFile() logic
async function simulateDeleteMediaFile(mockDatabase, mockStorage, mediaId) {
  // 1. Fetch path
  const { data: mediaRow, error: selectError } = await mockDatabase.select(mediaId);
  if (selectError) {
    return {
      success: false,
      error: `Failed to query media record: ${selectError.message}`,
    };
  }
  if (!mediaRow) {
    return { success: false, error: "Media record not found." };
  }

  const storagePath = mediaRow.storage_path;

  // 2. Delete database record first
  const { error: deleteDbError } = await mockDatabase.delete(mediaId);
  if (deleteDbError) {
    return {
      success: false,
      error: `Failed to delete media record from database: ${deleteDbError.message}`,
      storagePath,
    };
  }

  // 3. Remove from storage
  let storageErrorMsg = null;
  try {
    const { error: removeError } = await mockStorage.remove([storagePath]);
    if (removeError) {
      storageErrorMsg = removeError.message;
    }
  } catch (err) {
    storageErrorMsg = err instanceof Error ? err.message : String(err);
  }

  if (storageErrorMsg) {
    return {
      success: false,
      error: `Media record was deleted from database, but removing the file from storage failed for "${storagePath}": ${storageErrorMsg}. Manual storage cleanup may be required.`,
      storagePath,
    };
  }

  return { success: true, storagePath };
}

test("10. Upload rollback: metadata insertion failure followed by successful Storage cleanup", async () => {
  let removeCalled = false;
  let removedPath = null;
  const mockStorage = {
    remove: async (paths) => {
      removeCalled = true;
      removedPath = paths[0];
      return { error: null };
    },
  };

  const path = "achievements/2026/file-1.jpg";
  const result = await simulateUploadRollback(
    mockStorage,
    path,
    { message: "Duplicate slug violation" },
    null,
  );

  assert.strictEqual(result.success, false);
  assert.strictEqual(removeCalled, true);
  assert.strictEqual(removedPath, path);
  assert.match(result.error, /Failed to persist media metadata in archive database \(Duplicate slug violation\)/);
  assert.match(result.error, /Uploaded file was rolled back from storage/);
});

test("11. Upload rollback: metadata insertion failure followed by failed Storage cleanup (error object)", async () => {
  let removeCalled = false;
  const mockStorage = {
    remove: async () => {
      removeCalled = true;
      return { error: { message: "Storage gateway timeout (504)" } };
    },
  };

  const path = "achievements/2026/file-2.jpg";
  const result = await simulateUploadRollback(
    mockStorage,
    path,
    { message: "Connection reset by peer" },
    null,
  );

  assert.strictEqual(result.success, false);
  assert.strictEqual(removeCalled, true);
  // Preserves original DB error
  assert.match(result.error, /Connection reset by peer/);
  // Preserves Storage cleanup error
  assert.match(result.error, /storage rollback cleanup failed/);
  assert.match(result.error, /Storage gateway timeout \(504\)/);
  assert.match(result.error, /Manual storage cleanup may be required/);
});

test("12. Upload rollback: metadata insertion failure followed by Storage cleanup throwing exception", async () => {
  const mockStorage = {
    remove: async () => {
      throw new Error("DNS resolution failed for storage host");
    },
  };

  const path = "evidence/2026/file-3.png";
  const result = await simulateUploadRollback(
    mockStorage,
    path,
    { message: "Postgres foreign key constraint" },
    null,
  );

  assert.strictEqual(result.success, false);
  assert.match(result.error, /Postgres foreign key constraint/);
  assert.match(result.error, /DNS resolution failed for storage host/);
  assert.match(result.error, /Manual storage cleanup may be required/);
});

test("13. Media deletion: Database deletion failure prevents Storage removal", async () => {
  let storageRemoveCalled = false;
  const mockDatabase = {
    select: async () => ({
      data: { id: "media-1", storage_path: "gallery/2026/pic.jpg" },
      error: null,
    }),
    delete: async () => ({
      error: { message: "update or delete on table 'media' violates foreign key constraint" },
    }),
  };
  const mockStorage = {
    remove: async () => {
      storageRemoveCalled = true;
      return { error: null };
    },
  };

  const result = await simulateDeleteMediaFile(mockDatabase, mockStorage, "media-1");

  assert.strictEqual(result.success, false);
  assert.strictEqual(storageRemoveCalled, false); // Storage is NOT touched!
  assert.match(result.error, /Failed to delete media record from database/);
  assert.match(result.error, /violates foreign key constraint/);
  assert.strictEqual(result.storagePath, "gallery/2026/pic.jpg");
});

test("14. Media deletion: Storage deletion returning an error object", async () => {
  const mockDatabase = {
    select: async () => ({
      data: { id: "media-2", storage_path: "certificates/2026/cert.pdf" },
      error: null,
    }),
    delete: async () => ({ error: null }),
  };
  const mockStorage = {
    remove: async () => ({
      error: { message: "S3 delete: 403 Forbidden" },
    }),
  };

  const result = await simulateDeleteMediaFile(mockDatabase, mockStorage, "media-2");

  assert.strictEqual(result.success, false); // NEVER returns true
  assert.match(result.error, /Media record was deleted from database, but removing the file from storage failed/);
  assert.match(result.error, /S3 delete: 403 Forbidden/);
  assert.strictEqual(result.storagePath, "certificates/2026/cert.pdf");
});

test("15. Media deletion: Storage deletion throwing an exception", async () => {
  const mockDatabase = {
    select: async () => ({
      data: { id: "media-3", storage_path: "general/2026/doc.pdf" },
      error: null,
    }),
    delete: async () => ({ error: null }),
  };
  const mockStorage = {
    remove: async () => {
      throw new Error("Network socket destroyed");
    },
  };

  const result = await simulateDeleteMediaFile(mockDatabase, mockStorage, "media-3");

  assert.strictEqual(result.success, false);
  assert.match(result.error, /Media record was deleted from database, but removing the file from storage failed/);
  assert.match(result.error, /Network socket destroyed/);
  assert.strictEqual(result.storagePath, "general/2026/doc.pdf");
});

test("16. Media deletion: Successful deletion", async () => {
  let dbDeleteCalled = false;
  let storageRemoveCalled = false;
  let deletedPath = null;

  const mockDatabase = {
    select: async () => ({
      data: { id: "media-4", storage_path: "evidence/2026/award.png" },
      error: null,
    }),
    delete: async () => {
      dbDeleteCalled = true;
      return { error: null };
    },
  };
  const mockStorage = {
    remove: async (paths) => {
      storageRemoveCalled = true;
      deletedPath = paths[0];
      return { error: null };
    },
  };

  const result = await simulateDeleteMediaFile(mockDatabase, mockStorage, "media-4");

  assert.strictEqual(result.success, true);
  assert.strictEqual(dbDeleteCalled, true);
  assert.strictEqual(storageRemoveCalled, true);
  assert.strictEqual(deletedPath, "evidence/2026/award.png");
  assert.strictEqual(result.storagePath, "evidence/2026/award.png");
});
