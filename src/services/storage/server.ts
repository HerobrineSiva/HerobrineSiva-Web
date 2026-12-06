import "server-only";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { requireAdmin } from "@/features/auth/server/access";
import { getAdminSupabaseClient } from "@/services/database/server";

export const STORAGE_BUCKET = "archive-private";
export const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MiB (10,485,760 bytes)

export const ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const;

export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number];

export const ALLOWED_FOLDERS = [
  "certificates",
  "achievements",
  "projects",
  "gallery",
  "evidence",
  "avatars",
  "general",
] as const;

export type MediaFolder = (typeof ALLOWED_FOLDERS)[number];
export type MediaType = "image" | "document";
export type MediaState = "pending" | "ready" | "quarantined";
export type MediaVisibility = "private" | "unlisted" | "public";

export type MediaRecord = {
  id: string;
  storage_bucket: string;
  storage_path: string;
  original_filename: string;
  media_type: MediaType;
  mime_type: AllowedMimeType;
  byte_size: number;
  alt_text: string | null;
  state: MediaState;
  visibility: MediaVisibility;
  uploaded_by: string | null;
  created_at: string;
  updated_at: string;
};

export type ValidateMediaResult =
  | {
      valid: true;
      buffer: Buffer;
      mimeType: AllowedMimeType;
      mediaType: MediaType;
      sanitizedFilename: string;
      byteSize: number;
    }
  | {
      valid: false;
      error: string;
    };

export type UploadMediaInput = {
  fileBuffer: Buffer;
  originalFilename: string;
  declaredMimeType?: string;
  folder?: MediaFolder;
  altText?: string | null;
  visibility?: MediaVisibility;
  state?: MediaState;
};

export type UploadMediaResult =
  | {
      success: true;
      media: MediaRecord;
    }
  | {
      success: false;
      error: string;
    };

export type SignedUrlResult =
  | {
      success: true;
      signedUrl: string;
      expiresAt: number;
    }
  | {
      success: false;
      error: string;
    };

export type DeleteMediaResult = {
  success: boolean;
  error?: string;
  storagePath?: string;
};

const EXTENSION_MAP: Record<AllowedMimeType, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
};

/**
 * Inspect magic bytes of the buffer to determine its true MIME type.
 * Never trusts filename or browser-supplied headers alone.
 */
export function detectMimeType(buffer: Buffer): AllowedMimeType | null {
  if (!buffer || buffer.length < 4) {
    return null;
  }

  // JPEG: starts with FF D8 FF
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "image/jpeg";
  }

  // PNG: starts with 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  // WebP: RIFF header (bytes 0..3) with WEBP at bytes 8..11
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  // PDF: starts with %PDF- (bytes 0..4)
  if (buffer.subarray(0, 4).toString("ascii") === "%PDF") {
    return "application/pdf";
  }

  return null;
}

/**
 * Sanitize a filename to prevent path traversal and ensure compliant length.
 */
export function sanitizeFilename(
  rawFilename: string,
  mimeType: AllowedMimeType,
): string {
  const base = path.basename(rawFilename).trim();
  // Strip null bytes and dangerous shell/path characters
  const cleaned = base
    .replace(/\0/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/^\.+/, "")
    .slice(0, 240); // Leave room for extension

  const expectedExt = EXTENSION_MAP[mimeType];
  const currentExt = path.extname(cleaned).toLowerCase();

  let finalName = cleaned;
  if (!currentExt || currentExt !== expectedExt) {
    if (mimeType === "image/jpeg" && currentExt === ".jpeg") {
      // allow .jpeg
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

/**
 * Validate upload buffer, byte size, and format signatures.
 */
export function validateUploadBuffer(
  buffer: Buffer,
  originalFilename: string,
  declaredMimeType?: string,
): ValidateMediaResult {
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
      error:
        "Unsupported or invalid file format. Only JPEG, PNG, WebP, and PDF files are permitted.",
    };
  }

  if (declaredMimeType && declaredMimeType !== detectedMime) {
    // If declared type contradicts true detected magic bytes
    if (
      !(
        declaredMimeType === "image/jpg" &&
        detectedMime === "image/jpeg"
      )
    ) {
      return {
        valid: false,
        error: `File MIME type mismatch. Expected ${detectedMime}, but received ${declaredMimeType}.`,
      };
    }
  }

  const mediaType: MediaType =
    detectedMime === "application/pdf" ? "document" : "image";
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

/**
 * Generate a collision-resistant and path-traversal-free storage path.
 */
export function generateStoragePath(
  folder: MediaFolder,
  mimeType: AllowedMimeType,
): string {
  const safeFolder = ALLOWED_FOLDERS.includes(folder) ? folder : "general";
  const ext = EXTENSION_MAP[mimeType];
  const year = new Date().getUTCFullYear();
  const fileUuid = randomUUID();
  return `${safeFolder}/${year}/${fileUuid}${ext}`;
}

/**
 * Upload a media file into Supabase Storage and persist metadata in public.media.
 * Enforces admin authorization, performs atomic rollback if metadata insertion fails.
 */
export async function uploadMedia(
  input: UploadMediaInput,
): Promise<UploadMediaResult> {
  const session = await requireAdmin();

  const validated = validateUploadBuffer(
    input.fileBuffer,
    input.originalFilename,
    input.declaredMimeType,
  );

  if (!validated.valid) {
    return { success: false, error: validated.error };
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return {
      success: false,
      error: "Database or admin credentials are unavailable.",
    };
  }

  const folder = input.folder ?? "general";
  const storagePath = generateStoragePath(folder, validated.mimeType);

  // 1. Upload to Supabase Storage
  const { error: uploadError } = await database.client.storage
    .from(STORAGE_BUCKET)
    .upload(storagePath, validated.buffer, {
      contentType: validated.mimeType,
      cacheControl: "3600",
      upsert: false,
    });

  if (uploadError) {
    return {
      success: false,
      error: `Storage upload failed: ${uploadError.message}`,
    };
  }

  // 2. Record metadata in public.media
  const { data: mediaRow, error: insertError } = await database.client
    .from("media")
    .insert({
      storage_bucket: STORAGE_BUCKET,
      storage_path: storagePath,
      original_filename: validated.sanitizedFilename,
      media_type: validated.mediaType,
      mime_type: validated.mimeType,
      byte_size: validated.byteSize,
      alt_text: input.altText?.trim() || null,
      state: input.state ?? "ready",
      visibility: input.visibility ?? "public",
      uploaded_by: session.subject,
    })
    .select(
      "id, storage_bucket, storage_path, original_filename, media_type, mime_type, byte_size, alt_text, state, visibility, uploaded_by, created_at, updated_at",
    )
    .single();

  if (insertError || !mediaRow) {
    const dbErrorMsg = insertError ? insertError.message : "Record creation returned empty result";

    // 3. Rollback: remove the orphaned storage object
    let rollbackErrorMsg: string | null = null;
    try {
      const { error: removeError } = await database.client.storage
        .from(STORAGE_BUCKET)
        .remove([storagePath]);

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

  return {
    success: true,
    media: mediaRow as MediaRecord,
  };
}

/**
 * Generate a temporary signed URL for an authorized admin.
 * Requires owner/admin access.
 */
export async function createAdminSignedUrl(
  storagePath: string,
  expiresInSeconds = 3600,
): Promise<SignedUrlResult> {
  await requireAdmin();

  // Clamp expiration between 60s and 24 hours (86,400s)
  const expiration = Math.min(Math.max(60, expiresInSeconds), 86400);

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return {
      success: false,
      error: "Database or admin credentials are unavailable.",
    };
  }

  const { data, error } = await database.client.storage
    .from(STORAGE_BUCKET)
    .createSignedUrl(storagePath, expiration);

  if (error || !data?.signedUrl) {
    return {
      success: false,
      error: "Failed to generate signed URL.",
    };
  }

  const expiresAt = Math.floor(Date.now() / 1000) + expiration;
  return {
    success: true,
    signedUrl: data.signedUrl,
    expiresAt,
  };
}


/**
 * Delete a media item and its corresponding file in archive-private.
 * Requires admin authorization.
 */
export async function deleteMediaFile(
  mediaId: string,
): Promise<DeleteMediaResult> {
  await requireAdmin();

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return {
      success: false,
      error: "Database or admin credentials are unavailable.",
    };
  }

  // 1. Fetch path and verify record existence
  const { data: mediaRow, error: selectError } = await database.client
    .from("media")
    .select("id, storage_path")
    .eq("id", mediaId)
    .maybeSingle();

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

  // 2. Delete database record first to respect foreign key constraints.
  // If foreign key constraints or RLS prevent deletion, the storage object remains safe.
  const { error: deleteDbError } = await database.client
    .from("media")
    .delete()
    .eq("id", mediaId);

  if (deleteDbError) {
    return {
      success: false,
      error: `Failed to delete media record from database: ${deleteDbError.message}`,
      storagePath,
    };
  }

  // 3. Remove from storage
  let storageErrorMsg: string | null = null;
  try {
    const { error: removeError } = await database.client.storage
      .from(STORAGE_BUCKET)
      .remove([storagePath]);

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