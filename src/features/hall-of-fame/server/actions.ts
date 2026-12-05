"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/features/auth/server/access";
import { validateHallOfFamePostInput, isHallOfFameUuid } from "@/features/hall-of-fame/server/validation";
import type {
  HallOfFameCursor,
  HallOfFamePost,
  HallOfFamePublicationState,
} from "@/features/hall-of-fame/types";
import { getAdminSupabaseClient } from "@/services/database/server";
import { deleteMediaFile, MAX_FILE_SIZE, uploadMedia } from "@/services/storage/server";
import { getPublicHallOfFameFeed } from "@/features/hall-of-fame/server/public-repository";

export type HallOfFameActionResult =
  | { status: "success"; message: string; postId?: string }
  | {
      status: "invalid" | "forbidden" | "unavailable" | "error";
      message: string;
      fieldErrors?: Record<string, string>;
    };

export type HallOfFamePageResult =
  | { status: "success"; posts: HallOfFamePost[]; hasMore: boolean; nextCursor: HallOfFameCursor | null }
  | { status: "error"; message: string };

const imageMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const maxPhotos = 5;
const maxTotalPhotoSize = 20 * 1024 * 1024;

async function requireOwner() {
  const session = await requireAdmin("/admin/hall-of-fame");
  return session.role === "owner" ? session : null;
}

function revalidateHallOfFame() {
  revalidatePath("/");
  revalidatePath("/hall-of-fame");
  revalidatePath("/admin/hall-of-fame");
}

function getSingleString(formData: FormData, name: string): string | null {
  const values = formData.getAll(name);
  return values.length === 1 && typeof values[0] === "string"
    ? values[0]
    : null;
}

function hasMissingMigration(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const code = Reflect.get(error, "code");
  return code === "PGRST202" || code === "PGRST205" || code === "42P01";
}

async function cleanUploadedMedia(mediaIds: readonly string[]): Promise<boolean> {
  let success = true;
  for (const mediaId of mediaIds) {
    const result = await deleteMediaFile(mediaId);
    if (!result.success) success = false;
  }
  return success;
}

export async function saveHallOfFamePostAction(
  _previousState: HallOfFameActionResult | null,
  formData: FormData,
): Promise<HallOfFameActionResult> {
  const owner = await requireOwner();
  if (!owner) {
    return { status: "forbidden", message: "Only the owner can manage Hall of Fame posts." };
  }

  const state = getSingleString(formData, "publicationState");
  const title = getSingleString(formData, "title");
  const body = getSingleString(formData, "body");
  const id = getSingleString(formData, "id");
  const rawMediaIds = formData.getAll("mediaIds");
  const rawPhotoEntries = formData.getAll("photos");
  const photos: File[] = [];

  for (const entry of rawPhotoEntries) {
    if (!(entry instanceof File)) {
      return {
        status: "invalid",
        message: "Choose valid image files.",
        fieldErrors: { photos: "Choose valid image files." },
      };
    }
    if (entry.size === 0 && !entry.name) continue;
    photos.push(entry);
  }

  if (
    title === null ||
    body === null ||
    state === null ||
    (id === null && formData.getAll("id").length !== 0) ||
    rawMediaIds.some((mediaId) => typeof mediaId !== "string")
  ) {
    return { status: "invalid", message: "The post form is incomplete." };
  }

  const validation = validateHallOfFamePostInput({
    id: id || undefined,
    title,
    body,
    publicationState: state,
    mediaIds: rawMediaIds,
  });
  if (!validation.success) {
    return {
      status: "invalid",
      message: validation.message,
      fieldErrors: validation.fieldErrors,
    };
  }

  if (photos.length > maxPhotos || validation.values.mediaIds.length + photos.length > maxPhotos) {
    return {
      status: "invalid",
      message: "A post can contain up to five photographs.",
      fieldErrors: { photos: "Remove photographs so the post contains no more than five." },
    };
  }
  if (photos.some((photo) => photo.size <= 0)) {
    return {
      status: "invalid",
      message: "Uploaded photographs cannot be empty.",
      fieldErrors: { photos: "Choose non-empty JPEG, PNG, or WebP files." },
    };
  }
  if (
    photos.some(
      (photo) =>
        photo.size > MAX_FILE_SIZE ||
        !photo.type ||
        !imageMimeTypes.has(photo.type),
    ) ||
    photos.reduce((total, photo) => total + photo.size, 0) > maxTotalPhotoSize
  ) {
    return {
      status: "invalid",
      message: "Photos must be JPEG, PNG, or WebP, 10 MiB each, and 20 MiB total.",
      fieldErrors: { photos: "Check image formats and upload size limits." },
    };
  }
  if (
    validation.values.publicationState === "published" &&
    validation.values.mediaIds.length + photos.length === 0
  ) {
    return {
      status: "invalid",
      message: "Add at least one photograph before publishing.",
      fieldErrors: { photos: "A published post needs at least one photograph." },
    };
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return {
      status: database.status,
      message: "The authenticated Hall of Fame database is unavailable. No post was saved.",
    };
  }

  const uploadedMediaIds: string[] = [];
  for (const photo of photos) {
    const uploaded = await uploadMedia({
      fileBuffer: Buffer.from(await photo.arrayBuffer()),
      originalFilename: photo.name,
      declaredMimeType: photo.type,
      folder: "gallery",
      altText: validation.values.title ?? "Hall of Fame photograph",
      visibility: "private",
      state: "ready",
    });
    if (!uploaded.success) {
      const cleanupSucceeded = await cleanUploadedMedia(uploadedMediaIds);
      return {
        status: "error",
        message: cleanupSucceeded
          ? "A photograph could not be uploaded. No post was saved."
          : "A photograph upload failed and some private media may need cleanup in the Media Library.",
        fieldErrors: { photos: "Check the image format and storage availability." },
      };
    }
    uploadedMediaIds.push(uploaded.media.id);
  }

  const mediaIds = [...validation.values.mediaIds, ...uploadedMediaIds];
  const { data: savedId, error } = await database.client.rpc(
    "save_hall_of_fame_post",
    {
      p_id: validation.values.id ?? null,
      p_title: validation.values.title,
      p_body: validation.values.body,
      p_publication_state: validation.values.publicationState,
      p_media_ids: mediaIds,
    },
  );

  if (error || typeof savedId !== "string" || !isHallOfFameUuid(savedId)) {
    const cleanupSucceeded = await cleanUploadedMedia(uploadedMediaIds);
    return {
      status: "error",
      message: cleanupSucceeded
        ? hasMissingMigration(error)
          ? "Apply the Hall of Fame database migration before saving posts."
          : "The post could not be saved. Check the selected photographs and try again."
        : "The post could not be saved and uploaded media may need cleanup in the Media Library.",
    };
  }

  revalidateHallOfFame();
  return {
    status: "success",
    message:
      validation.values.publicationState === "published"
        ? "Hall of Fame post published."
        : "Hall of Fame draft saved.",
    postId: savedId,
  };
}

export async function setHallOfFamePublicationAction(
  postId: string,
  publicationState: HallOfFamePublicationState,
): Promise<HallOfFameActionResult> {
  const owner = await requireOwner();
  if (!owner) {
    return { status: "forbidden", message: "Only the owner can manage Hall of Fame posts." };
  }
  if (
    !isHallOfFameUuid(postId) ||
    (publicationState !== "draft" && publicationState !== "published")
  ) {
    return { status: "invalid", message: "Choose a valid post and publication state." };
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return { status: database.status, message: "Hall of Fame storage is unavailable." };
  }
  const { error } = await database.client.rpc("set_hall_of_fame_post_state", {
    p_post_id: postId,
    p_publication_state: publicationState,
  });
  if (error) {
    return {
      status: "error",
      message: hasMissingMigration(error)
        ? "Apply the Hall of Fame database migration before changing publication."
        : "The post publication state could not be updated.",
    };
  }

  revalidateHallOfFame();
  return {
    status: "success",
    message: publicationState === "published" ? "Post published." : "Post unpublished.",
  };
}

export async function deleteHallOfFamePostAction(
  postId: string,
  confirmation: unknown,
): Promise<HallOfFameActionResult> {
  const owner = await requireOwner();
  if (!owner) {
    return { status: "forbidden", message: "Only the owner can manage Hall of Fame posts." };
  }
  if (!isHallOfFameUuid(postId) || confirmation !== "DELETE") {
    return { status: "invalid", message: "Confirm the post deletion before continuing." };
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return { status: database.status, message: "Hall of Fame storage is unavailable." };
  }
  const { data, error } = await database.client
    .from("hall_of_fame_posts")
    .delete()
    .eq("id", postId)
    .select("id")
    .maybeSingle();
  if (error || !data) {
    return { status: "error", message: "The post could not be deleted." };
  }

  revalidateHallOfFame();
  return { status: "success", message: "Hall of Fame post deleted." };
}

export async function loadOlderHallOfFameAction(
  cursor: HallOfFameCursor,
): Promise<HallOfFamePageResult> {
  if (
    !cursor ||
    !isHallOfFameUuid(cursor.id) ||
    typeof cursor.publishedAt !== "string"
  ) {
    return { status: "error", message: "The older-post cursor is invalid." };
  }
  const result = await getPublicHallOfFameFeed(cursor);
  return result.status === "ready"
    ? {
        status: "success",
        posts: [...result.posts],
        hasMore: result.hasMore,
        nextCursor: result.nextCursor,
      }
    : {
        status: "error",
        message: "Older Hall of Fame posts could not be loaded.",
      };
}
