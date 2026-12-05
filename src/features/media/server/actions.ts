"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/features/auth/server/access";
import { getAdminSupabaseClient } from "@/services/database/server";
import {
  MAX_FILE_SIZE,
  STORAGE_BUCKET,
  createAdminSignedUrl,
  deleteMediaFile,
  uploadMedia,
} from "@/services/storage/server";
import {
  validateMediaMetadata,
  validateMediaMetadataFields,
  type MediaMetadataFieldErrors,
} from "@/features/media/server/validation";

export type MediaActionState = {
  status: "idle" | "invalid" | "unavailable" | "error" | "success";
  fieldErrors?: MediaMetadataFieldErrors & { file?: string };
  message?: string;
};

export type MediaOperationResult =
  | { success: true; message: string; signedUrl?: string; expiresAt?: number }
  | { success: false; message: string; inUse?: boolean };

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type AdminClient = Extract<
  Awaited<ReturnType<typeof getAdminSupabaseClient>>,
  { status: "available" }
>["client"];

function invalidateMediaPages() {
  for (const path of [
    "/admin/media",
    "/",
    "/certificates",
    "/achievements",
    "/projects",
  ]) {
    revalidatePath(path);
  }
}

function databaseUnavailableState(
  status: "unavailable" | "error",
): MediaActionState {
  return {
    status,
    message:
      status === "unavailable"
        ? "The authenticated media database is unavailable."
        : "The media database request failed. Try again or contact an administrator.",
  };
}

export async function uploadMediaAction(
  _previousState: MediaActionState,
  formData: FormData,
): Promise<MediaActionState> {
  await requireAdmin("/admin/media");

  const fileEntries = formData.getAll("file");
  if (fileEntries.length !== 1 || !(fileEntries[0] instanceof File)) {
    return {
      status: "invalid",
      fieldErrors: { file: "Choose one supported image or PDF file." },
      message: "Choose a file before uploading.",
    };
  }

  const file = fileEntries[0];
  if (file.size === 0 || file.size > MAX_FILE_SIZE) {
    return {
      status: "invalid",
      fieldErrors: {
        file:
          file.size === 0
            ? "The selected file is empty."
            : "Files must be 10 MiB or smaller.",
      },
      message: "The selected file does not meet the upload limits.",
    };
  }

  const fields = validateMediaMetadataFields(formData);
  if (!fields.success) {
    return {
      status: "invalid",
      fieldErrors: fields.fieldErrors,
      message: "Review the media visibility and alternative text.",
    };
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return databaseUnavailableState(database.status);
  }

  const upload = await uploadMedia({
    fileBuffer: Buffer.from(await file.arrayBuffer()),
    originalFilename: file.name,
    declaredMimeType: file.type || undefined,
    folder: "general",
    altText: fields.values.alt_text,
    visibility: fields.values.visibility,
    state: "ready",
  });

  if (!upload.success) {
    const isValidationError =
      upload.error === "File is empty." ||
      upload.error.startsWith("Unsupported or invalid file format.") ||
      upload.error.startsWith("File MIME type mismatch.") ||
      upload.error.startsWith("File size exceeds");
    return {
      status: "error",
      message: upload.error.includes("Manual storage cleanup may be required")
        ? "Upload failed and storage cleanup may need administrator review."
        : isValidationError
          ? upload.error
          : "The file could not be stored. Check its format and storage availability, then try again.",
    };
  }

  invalidateMediaPages();
  return {
    status: "success",
    message: `${upload.media.original_filename} was uploaded.`,
  };
}

export async function updateMediaMetadataAction(
  _previousState: MediaActionState,
  formData: FormData,
): Promise<MediaActionState> {
  await requireAdmin("/admin/media");

  const validation = validateMediaMetadata(formData);
  if (!validation.success) {
    return {
      status: "invalid",
      fieldErrors: validation.fieldErrors,
      message: "Review the highlighted media fields.",
    };
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return databaseUnavailableState(database.status);
  }

  const { data, error } = await database.client
    .from("media")
    .update({
      alt_text: validation.values.alt_text,
      visibility: validation.values.visibility,
    })
    .eq("id", validation.values.id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return {
      status: "error",
      message: "Media metadata could not be updated. Check access and try again.",
    };
  }

  invalidateMediaPages();
  return { status: "success", message: "Media metadata updated." };
}

export async function createMediaPreviewAction(
  mediaId: string,
): Promise<MediaOperationResult> {
  await requireAdmin("/admin/media");
  if (!uuidPattern.test(mediaId)) {
    return { success: false, message: "Choose a valid media record." };
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return {
      success: false,
      message: "The authenticated media database is unavailable.",
    };
  }

  const { data, error } = await database.client
    .from("media")
    .select("storage_bucket,storage_path")
    .eq("id", mediaId)
    .maybeSingle();
  if (error || !data) {
    return { success: false, message: "The media record could not be found." };
  }
  if (data.storage_bucket !== STORAGE_BUCKET) {
    return {
      success: false,
      message: "This media record uses a bucket not supported by the current preview service.",
    };
  }

  const preview = await createAdminSignedUrl(data.storage_path, 900);
  if (!preview.success) {
    return { success: false, message: preview.error };
  }

  return {
    success: true,
    message: "A private preview link was created and expires in 15 minutes.",
    signedUrl: preview.signedUrl,
    expiresAt: preview.expiresAt,
  };
}

async function checkMediaRelationships(
  database: AdminClient,
  mediaId: string,
): Promise<
  | { status: "clear" }
  | { status: "unsupported_bucket" }
  | {
      status: "linked";
      counts: { achievements: number; certificates: number; projects: number };
    }
  | { status: "error" }
> {
  const media = await database
    .from("media")
    .select("storage_bucket")
    .eq("id", mediaId)
    .maybeSingle();
  if (media.error || !media.data) return { status: "error" };
  if (media.data.storage_bucket !== STORAGE_BUCKET) {
    return { status: "unsupported_bucket" };
  }

  const [achievements, certificates, projects] = await Promise.all([
    database
      .from("achievement_media")
      .select("media_id")
      .eq("media_id", mediaId),
    database
      .from("certificate_media")
      .select("media_id")
      .eq("media_id", mediaId),
    database.from("project_media").select("media_id").eq("media_id", mediaId),
  ]);
  if (achievements.error || certificates.error || projects.error) {
    return { status: "error" };
  }

  const counts = {
    achievements: achievements.data?.length ?? 0,
    certificates: certificates.data?.length ?? 0,
    projects: projects.data?.length ?? 0,
  };
  return Object.values(counts).some((count) => count > 0)
    ? { status: "linked", counts }
    : { status: "clear" };
}

export async function deleteMediaAction(
  mediaId: string,
): Promise<MediaOperationResult> {
  await requireAdmin("/admin/media");
  if (!uuidPattern.test(mediaId)) {
    return { success: false, message: "Choose a valid media record." };
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return {
      success: false,
      message: "The authenticated media database is unavailable.",
    };
  }

  const relationshipCheck = await checkMediaRelationships(
    database.client,
    mediaId,
  );
  if (relationshipCheck.status === "error") {
    return {
      success: false,
      message: "Media relationships could not be checked. Nothing was deleted.",
    };
  }
  if (relationshipCheck.status === "unsupported_bucket") {
    return {
      success: false,
      message:
        "This media record belongs to a storage bucket unsupported by the current deletion service. Nothing was deleted.",
    };
  }
  if (relationshipCheck.status === "linked") {
    const usages = Object.entries(relationshipCheck.counts)
      .filter(([, count]) => count > 0)
      .map(([kind, count]) => `${count} ${kind}`)
      .join(", ");
    return {
      success: false,
      inUse: true,
      message: `This file is linked to ${usages}. Remove those relationships before deleting it.`,
    };
  }

  const deletion = await deleteMediaFile(mediaId);
  if (!deletion.success) {
    const storageCleanupFailed = deletion.error?.startsWith(
      "Media record was deleted from database, but removing the file from storage failed",
    );
    if (storageCleanupFailed) invalidateMediaPages();
    return {
      success: false,
      message: storageCleanupFailed
        ? "The media record was deleted, but its storage object could not be removed. Contact an administrator; do not retry this deletion."
        : deletion.error === "Media record not found."
          ? deletion.error
          : "The media file could not be deleted. No storage path or credential information is exposed.",
    };
  }

  invalidateMediaPages();
  return { success: true, message: "Media file and storage object deleted." };
}
