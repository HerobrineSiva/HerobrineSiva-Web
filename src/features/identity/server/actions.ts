"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/features/auth/server/access";
import { requireFreshAdminMfa } from "@/features/auth/server/fresh-mfa";
import {
  createDefaultProfileStudioConfig,
  type ProfileStudioConfig,
} from "@/features/identity/config";
import { AVATAR_MAX_FILE_SIZE } from "@/features/identity/constants";
import type { AvatarMediaPreview } from "@/features/identity/server/admin-repository";
import {
  parseProfileStudioConfig,
  validateProfileStudioConfig,
} from "@/features/identity/validation";
import { ownerProfileIdentity } from "@/features/profile/identity";
import { resolveOwnerCanonicalProfile } from "@/features/profile/server/canonical-profile";
import { getAdminSupabaseClient } from "@/services/database/server";
import {
  createAdminSignedUrl,
  deleteMediaFile,
  detectMimeType,
  uploadMedia,
} from "@/services/storage/server";

const ALLOWED_AVATAR_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export type IdentityStudioActionResult =
  | {
      status: "success";
      message: string;
      draftVersion?: number;
      publishedVersion?: number;
      publishedAt?: string | null;
      config?: ProfileStudioConfig;
      avatar?: AvatarMediaPreview | null;
    }
  | {
      status: "invalid" | "conflict" | "unavailable" | "error";
      message: string;
      fieldErrors?: Record<string, string>;
    };

function revalidateIdentityPages() {
  revalidatePath("/admin/identity");
  revalidatePath("/profile");
}

function isMissingRelationError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const code = Reflect.get(error, "code");
  return code === "PGRST205" || code === "42P01" || code === "PGRST202";
}

function extractPgCode(error: unknown): string | null {
  if (typeof error !== "object" || error === null) return null;
  const codeValue = Reflect.get(error, "code");
  return typeof codeValue === "string" && /^[A-Z0-9_]{2,20}$/i.test(codeValue)
    ? codeValue.toUpperCase()
    : null;
}

function isValidDraftVersion(version: number): boolean {
  return Number.isSafeInteger(version) && version >= 0;
}

async function cleanupOrphanedDraftAvatar(
  mediaId: string | null,
  publishedAvatarId: string | null,
) {
  if (!mediaId || mediaId === publishedAvatarId) return;
  try {
    await deleteMediaFile(mediaId);
  } catch {
    // Non-fatal cleanup; media remains private in archive-private.
  }
}

async function requireAuthenticatedOwnerStudio() {
  const session = await requireAdmin("/admin/identity");
  if (session.role !== "owner") {
    return {
      ok: false as const,
      result: {
        status: "error" as const,
        message: "Only the authenticated profile owner can modify Identity Studio.",
      },
    };
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return {
      ok: false as const,
      result: {
        status: database.status,
        message:
          database.status === "unavailable"
            ? "Identity Studio storage is unavailable. No changes were made."
            : "Identity Studio could not connect to the database.",
      },
    };
  }

  const profile = await resolveOwnerCanonicalProfile(
    database.client,
    session.subject,
  );
  if (profile.status !== "ready") {
    return {
      ok: false as const,
      result: {
        status: "error" as const,
        message:
          profile.status === "missing"
            ? "Connect the canonical profile before editing Identity Studio."
            : "The canonical profile ownership could not be verified.",
      },
    };
  }

  return {
    ok: true as const,
    session,
    client: database.client,
    profileId: profile.id,
  };
}

export async function saveIdentityDraftAction(
  rawConfig: unknown,
  expectedDraftVersion: number,
): Promise<IdentityStudioActionResult> {
  const context = await requireAuthenticatedOwnerStudio();
  if (!context.ok) return context.result;
  if (!isValidDraftVersion(expectedDraftVersion)) {
    return { status: "invalid", message: "The draft version is invalid." };
  }

  const validation = validateProfileStudioConfig(rawConfig);
  if (!validation.success) {
    return {
      status: "invalid",
      message: validation.error,
      fieldErrors: validation.fieldErrors,
    };
  }

  const existing = await context.client
    .from("profile_studio_configs")
    .select("profile_id,draft_version")
    .eq("profile_id", context.profileId)
    .maybeSingle();

  if (existing.error) {
    return {
      status: "error",
      message: isMissingRelationError(existing.error)
        ? "Identity Studio database migration is not installed yet. No changes were saved."
        : "The current draft state could not be checked.",
    };
  }

  if (!existing.data) {
    if (expectedDraftVersion !== 0) {
      return {
        status: "conflict",
        message:
          "Another session modified the draft. Reload Identity Studio before saving.",
      };
    }

    const inserted = await context.client
      .from("profile_studio_configs")
      .insert({
        profile_id: context.profileId,
        draft_config: validation.config,
        draft_version: 1,
        published_version: 0,
      })
      .select("draft_version")
      .single();

    if (inserted.error || !inserted.data) {
      if (extractPgCode(inserted.error) === "23505") {
        return {
          status: "conflict",
          message:
            "Another session created the draft first. Reload Identity Studio before saving.",
        };
      }
      return {
        status: "error",
        message: "Draft changes could not be saved.",
      };
    }

    revalidateIdentityPages();
    return {
      status: "success",
      message: "Draft saved. Public /profile remains unchanged until you publish.",
      draftVersion: inserted.data.draft_version as number,
      config: validation.config,
    };
  }

  const currentVersion =
    typeof existing.data.draft_version === "number"
      ? existing.data.draft_version
      : 1;
  if (currentVersion !== expectedDraftVersion) {
    return {
      status: "conflict",
      message:
        "This draft was updated elsewhere. Reload Identity Studio before saving.",
    };
  }

  const nextVersion = currentVersion + 1;
  const updated = await context.client
    .from("profile_studio_configs")
    .update({
      draft_config: validation.config,
      draft_version: nextVersion,
    })
    .eq("profile_id", context.profileId)
    .eq("draft_version", currentVersion)
    .select("draft_version")
    .maybeSingle();

  if (updated.error) {
    return { status: "error", message: "Draft changes could not be saved." };
  }
  if (!updated.data) {
    return {
      status: "conflict",
      message:
        "This draft changed concurrently. Reload Identity Studio before saving.",
    };
  }

  revalidateIdentityPages();
  return {
    status: "success",
    message: "Draft saved. Public /profile remains unchanged until you publish.",
    draftVersion: updated.data.draft_version as number,
    config: validation.config,
  };
}

export async function uploadProfileAvatarAction(
  formData: FormData,
): Promise<IdentityStudioActionResult> {
  const context = await requireAuthenticatedOwnerStudio();
  if (!context.ok) return context.result;

  const fileEntries = formData.getAll("file");
  if (fileEntries.length !== 1 || !(fileEntries[0] instanceof File)) {
    return {
      status: "invalid",
      message: "Choose one JPEG, PNG, or WebP profile image.",
      fieldErrors: { avatar: "Choose a single image file." },
    };
  }

  const file = fileEntries[0];
  if (file.size === 0 || file.size > AVATAR_MAX_FILE_SIZE) {
    return {
      status: "invalid",
      message:
        file.size === 0
          ? "The selected image file is empty."
          : "Profile pictures must be 5 MiB or smaller.",
      fieldErrors: {
        avatar:
          file.size === 0
            ? "The selected image is empty."
            : "Maximum profile picture size is 5 MiB.",
      },
    };
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const detectedMime = detectMimeType(buffer);
  if (!detectedMime || !ALLOWED_AVATAR_MIME_TYPES.has(detectedMime)) {
    return {
      status: "invalid",
      message:
        "Unsupported image format. Upload a valid JPEG, PNG, or WebP image.",
      fieldErrors: {
        avatar: "Only JPEG, PNG, and WebP images are supported for profile pictures.",
      },
    };
  }

  const rawVersion = formData.get("expected_draft_version");
  const expectedDraftVersion =
    typeof rawVersion === "string" && /^\d+$/.test(rawVersion)
      ? Number(rawVersion)
      : Number.NaN;
  if (!isValidDraftVersion(expectedDraftVersion)) {
    return { status: "invalid", message: "The draft version is invalid." };
  }
  const rawAltText = formData.get("alt_text");
  const altText =
    typeof rawAltText === "string" && rawAltText.trim().length > 0
      ? rawAltText.trim().slice(0, 200)
      : "Profile portrait";

  const existing = await context.client
    .from("profile_studio_configs")
    .select(
      "profile_id,draft_config,draft_avatar_media_id,published_avatar_media_id,draft_version",
    )
    .eq("profile_id", context.profileId)
    .maybeSingle();

  if (existing.error) {
    return {
      status: "error",
      message: isMissingRelationError(existing.error)
        ? "Identity Studio database migration is not installed yet. No image was uploaded."
        : "The current studio record could not be verified.",
    };
  }

  const currentVersion =
    existing.data && typeof existing.data.draft_version === "number"
      ? existing.data.draft_version
      : 0;
  if (currentVersion !== expectedDraftVersion) {
    return {
      status: "conflict",
      message:
        "The draft changed in another session. Reload before uploading a new image.",
    };
  }

  // Strictly upload draft avatar as private so unpublished images are never publicly accessible.
  const upload = await uploadMedia({
    fileBuffer: buffer,
    originalFilename: file.name,
    declaredMimeType: file.type || undefined,
    folder: "avatars",
    altText,
    visibility: "private",
    state: "ready",
  });

  if (!upload.success) {
    return {
      status: "error",
      message: upload.error,
    };
  }

  const prevDraftAvatarId =
    existing.data && typeof existing.data.draft_avatar_media_id === "string"
      ? existing.data.draft_avatar_media_id
      : null;
  const publishedAvatarId =
    existing.data && typeof existing.data.published_avatar_media_id === "string"
      ? existing.data.published_avatar_media_id
      : null;

  let nextDraftVersion = 1;
  if (!existing.data) {
    const profileRow = await context.client
      .from("profiles")
      .select("display_name,biography")
      .eq("id", context.profileId)
      .maybeSingle();

    const defaultConfig = createDefaultProfileStudioConfig({
      displayName:
        typeof profileRow.data?.display_name === "string"
          ? profileRow.data.display_name
          : ownerProfileIdentity.displayName,
      biography:
        typeof profileRow.data?.biography === "string"
          ? profileRow.data.biography
          : "",
    });
    defaultConfig.identity.avatarAltText = altText;

    const inserted = await context.client
      .from("profile_studio_configs")
      .insert({
        profile_id: context.profileId,
        draft_config: defaultConfig,
        draft_avatar_media_id: upload.media.id,
        draft_version: 1,
        published_version: 0,
      })
      .select("draft_version")
      .single();

    if (inserted.error || !inserted.data) {
      await cleanupOrphanedDraftAvatar(upload.media.id, null);
      return {
        status:
          extractPgCode(inserted.error) === "23505" ? "conflict" : "error",
        message: "The uploaded draft profile picture could not be linked.",
      };
    }
    nextDraftVersion = inserted.data.draft_version as number;
  } else {
    nextDraftVersion = currentVersion + 1;
    const updated = await context.client
      .from("profile_studio_configs")
      .update({
        draft_avatar_media_id: upload.media.id,
        draft_version: nextDraftVersion,
      })
      .eq("profile_id", context.profileId)
      .eq("draft_version", currentVersion)
      .select("draft_version")
      .maybeSingle();

    if (updated.error || !updated.data) {
      await cleanupOrphanedDraftAvatar(upload.media.id, publishedAvatarId);
      return {
        status: updated.error ? "error" : "conflict",
        message: updated.error
          ? "The uploaded draft profile picture could not be saved."
          : "The draft changed concurrently. Reload before uploading.",
      };
    }

    await cleanupOrphanedDraftAvatar(prevDraftAvatarId, publishedAvatarId);
  }

  const signed = await createAdminSignedUrl(upload.media.storage_path, 900);
  if (!signed.success) {
    revalidateIdentityPages();
    return {
      status: "success",
      message: "Draft profile picture uploaded privately. Reload to preview.",
      draftVersion: nextDraftVersion,
      avatar: null,
    };
  }

  revalidateIdentityPages();
  return {
    status: "success",
    message:
      "Draft profile picture uploaded privately. Publish when ready to show it on /profile.",
    draftVersion: nextDraftVersion,
    avatar: {
      mediaId: upload.media.id,
      signedUrl: signed.signedUrl,
      expiresAt: signed.expiresAt,
      filename: upload.media.original_filename,
      mimeType: upload.media.mime_type,
      byteSize: upload.media.byte_size,
    },
  };
}

export async function removeDraftAvatarAction(
  expectedDraftVersion: number,
): Promise<IdentityStudioActionResult> {
  const context = await requireAuthenticatedOwnerStudio();
  if (!context.ok) return context.result;
  if (!isValidDraftVersion(expectedDraftVersion)) {
    return { status: "invalid", message: "The draft version is invalid." };
  }

  const existing = await context.client
    .from("profile_studio_configs")
    .select("draft_avatar_media_id,published_avatar_media_id,draft_version")
    .eq("profile_id", context.profileId)
    .maybeSingle();

  if (existing.error || !existing.data) {
    return {
      status: "error",
      message: "No draft studio configuration was found.",
    };
  }

  const currentVersion =
    typeof existing.data.draft_version === "number"
      ? existing.data.draft_version
      : 1;
  if (currentVersion !== expectedDraftVersion) {
    return {
      status: "conflict",
      message: "The draft changed concurrently. Reload before removing the image.",
    };
  }

  const prevDraftAvatarId =
    typeof existing.data.draft_avatar_media_id === "string"
      ? existing.data.draft_avatar_media_id
      : null;
  const publishedAvatarId =
    typeof existing.data.published_avatar_media_id === "string"
      ? existing.data.published_avatar_media_id
      : null;

  const nextVersion = currentVersion + 1;
  const updated = await context.client
    .from("profile_studio_configs")
    .update({
      draft_avatar_media_id: null,
      draft_version: nextVersion,
    })
    .eq("profile_id", context.profileId)
    .eq("draft_version", currentVersion)
    .select("draft_version")
    .maybeSingle();

  if (updated.error || !updated.data) {
    return {
      status: updated.error ? "error" : "conflict",
      message: updated.error
        ? "Draft profile picture could not be removed."
        : "The draft changed concurrently. Reload before retrying.",
    };
  }

  await cleanupOrphanedDraftAvatar(prevDraftAvatarId, publishedAvatarId);

  revalidateIdentityPages();
  return {
    status: "success",
    message:
      "Draft profile picture removed. Any published picture remains live until you publish.",
    draftVersion: nextVersion,
    avatar: null,
  };
}

export async function discardIdentityDraftAction(
  expectedDraftVersion: number,
): Promise<IdentityStudioActionResult> {
  const context = await requireAuthenticatedOwnerStudio();
  if (!context.ok) return context.result;
  if (!isValidDraftVersion(expectedDraftVersion)) {
    return { status: "invalid", message: "The draft version is invalid." };
  }

  const existing = await context.client
    .from("profile_studio_configs")
    .select(
      "published_config,draft_avatar_media_id,published_avatar_media_id,draft_version",
    )
    .eq("profile_id", context.profileId)
    .maybeSingle();

  if (existing.error) {
    return { status: "error", message: "Draft could not be discarded." };
  }
  if (!existing.data) {
    return {
      status: "success",
      message: "Draft is already aligned with the published profile.",
      draftVersion: 0,
    };
  }

  const currentVersion =
    typeof existing.data.draft_version === "number"
      ? existing.data.draft_version
      : 1;
  if (currentVersion !== expectedDraftVersion) {
    return {
      status: "conflict",
      message: "The draft changed concurrently. Reload before discarding.",
    };
  }

  const profileRow = await context.client
    .from("profiles")
    .select("display_name,biography")
    .eq("id", context.profileId)
    .maybeSingle();

  const fallbackOverrides = {
    displayName:
      typeof profileRow.data?.display_name === "string"
        ? profileRow.data.display_name
        : ownerProfileIdentity.displayName,
    biography:
      typeof profileRow.data?.biography === "string"
        ? profileRow.data.biography
        : "",
  };

  const resetConfig =
    existing.data.published_config !== null &&
    existing.data.published_config !== undefined
      ? parseProfileStudioConfig(existing.data.published_config, fallbackOverrides)
      : createDefaultProfileStudioConfig(fallbackOverrides);

  const prevDraftAvatarId =
    typeof existing.data.draft_avatar_media_id === "string"
      ? existing.data.draft_avatar_media_id
      : null;
  const publishedAvatarId =
    typeof existing.data.published_avatar_media_id === "string"
      ? existing.data.published_avatar_media_id
      : null;

  const nextVersion = currentVersion + 1;
  const updated = await context.client
    .from("profile_studio_configs")
    .update({
      draft_config: resetConfig,
      draft_avatar_media_id: publishedAvatarId,
      draft_version: nextVersion,
    })
    .eq("profile_id", context.profileId)
    .eq("draft_version", currentVersion)
    .select("draft_version")
    .maybeSingle();

  if (updated.error || !updated.data) {
    return {
      status: updated.error ? "error" : "conflict",
      message: updated.error
        ? "Draft could not be reset to the published version."
        : "The draft changed concurrently. Reload before resetting.",
    };
  }

  await cleanupOrphanedDraftAvatar(prevDraftAvatarId, publishedAvatarId);

  let publishedAvatar: AvatarMediaPreview | null = null;
  if (publishedAvatarId) {
    const mediaRow = await context.client
      .from("media")
      .select("id,storage_path,original_filename,mime_type,byte_size")
      .eq("id", publishedAvatarId)
      .maybeSingle();
    if (mediaRow.data && typeof mediaRow.data.storage_path === "string") {
      const signed = await createAdminSignedUrl(mediaRow.data.storage_path, 900);
      if (signed.success) {
        publishedAvatar = {
          mediaId: String(mediaRow.data.id),
          signedUrl: signed.signedUrl,
          expiresAt: signed.expiresAt,
          filename: String(mediaRow.data.original_filename ?? "avatar"),
          mimeType: String(mediaRow.data.mime_type ?? "image/webp"),
          byteSize: Number(mediaRow.data.byte_size ?? 0),
        };
      }
    }
  }

  revalidateIdentityPages();
  return {
    status: "success",
    message: "Draft reset to the currently published profile.",
    draftVersion: nextVersion,
    config: resetConfig,
    avatar: publishedAvatar,
  };
}

export async function publishIdentityStudioAction(
  code: unknown,
  rawConfig: unknown,
  expectedDraftVersion: number,
): Promise<IdentityStudioActionResult> {
  const mfa = await requireFreshAdminMfa([code], "/admin/identity");
  if (mfa.status !== "verified") {
    return { status: mfa.status, message: mfa.message };
  }
  if (mfa.session.role !== "owner") {
    return {
      status: "error",
      message: "Only the authenticated profile owner can publish the profile.",
    };
  }
  if (!isValidDraftVersion(expectedDraftVersion)) {
    return { status: "invalid", message: "The draft version is invalid." };
  }

  const validation = validateProfileStudioConfig(rawConfig);
  if (!validation.success) {
    return {
      status: "invalid",
      message: validation.error,
      fieldErrors: validation.fieldErrors,
    };
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return {
      status: database.status,
      message: "Identity Studio storage is unavailable. No changes were published.",
    };
  }

  const profile = await resolveOwnerCanonicalProfile(
    database.client,
    mfa.session.subject,
  );
  if (profile.status !== "ready") {
    return {
      status: "error",
      message: "The canonical owner profile could not be verified.",
    };
  }

  // Persist the validated draft first with optimistic concurrency before atomic publish RPC.
  const existing = await database.client
    .from("profile_studio_configs")
    .select("draft_version")
    .eq("profile_id", profile.id)
    .maybeSingle();

  if (existing.error) {
    return {
      status: "error",
      message: isMissingRelationError(existing.error)
        ? "Identity Studio database migration is not installed yet. Nothing was published."
        : "The draft could not be verified before publishing.",
    };
  }

  let versionToPublish = expectedDraftVersion;
  if (!existing.data) {
    if (expectedDraftVersion !== 0) {
      return {
        status: "conflict",
        message: "The draft changed concurrently. Reload before publishing.",
      };
    }
    const inserted = await database.client
      .from("profile_studio_configs")
      .insert({
        profile_id: profile.id,
        draft_config: validation.config,
        draft_version: 1,
        published_version: 0,
      })
      .select("draft_version")
      .single();

    if (inserted.error || !inserted.data) {
      if (extractPgCode(inserted.error) === "23505") {
        return {
          status: "conflict",
          message: "Another session created the draft first. Reload before publishing.",
        };
      }
      return {
        status: "error",
        message: "Draft could not be prepared for publishing.",
      };
    }
    versionToPublish = inserted.data.draft_version as number;
  } else {
    const currentVersion =
      typeof existing.data.draft_version === "number"
        ? existing.data.draft_version
        : 1;
    if (currentVersion !== expectedDraftVersion) {
      return {
        status: "conflict",
        message: "The draft changed in another session. Reload before publishing.",
      };
    }
    const updated = await database.client
      .from("profile_studio_configs")
      .update({
        draft_config: validation.config,
        draft_version: currentVersion + 1,
      })
      .eq("profile_id", profile.id)
      .eq("draft_version", currentVersion)
      .select("draft_version")
      .maybeSingle();

    if (updated.error || !updated.data) {
      return {
        status: updated.error ? "error" : "conflict",
        message: updated.error
          ? "Draft could not be saved before publishing."
          : "The draft changed concurrently. Reload before publishing.",
      };
    }
    versionToPublish = updated.data.draft_version as number;
  }

  const { data, error } = await database.client.rpc("publish_profile_studio", {
    p_expected_draft_version: versionToPublish,
  });

  if (error) {
    const errorCode = extractPgCode(error);
    if (errorCode === "PGRST202") {
      return {
        status: "error",
        message: "Identity Studio publishing RPC is not installed yet.",
      };
    }
    if (errorCode === "40001") {
      return {
        status: "conflict",
        message: "The draft changed concurrently during publish. Reload and retry.",
      };
    }
    if (errorCode === "42501") {
      return {
        status: "error",
        message: "Database authorization or fresh MFA check rejected publishing.",
      };
    }
    return {
      status: "error",
      message: `Profile publication failed${errorCode ? ` (${errorCode})` : ""}.`,
    };
  }

  const row = Array.isArray(data) ? data[0] : data;
  const draftVersion =
    row && typeof Reflect.get(row, "draft_version") === "number"
      ? (Reflect.get(row, "draft_version") as number)
      : versionToPublish + 1;
  const publishedVersion =
    row && typeof Reflect.get(row, "published_version") === "number"
      ? (Reflect.get(row, "published_version") as number)
      : 1;
  const publishedAt =
    row && typeof Reflect.get(row, "published_at") === "string"
      ? (Reflect.get(row, "published_at") as string)
      : new Date().toISOString();

  revalidateIdentityPages();
  return {
    status: "success",
    message: "Profile changes published to /profile.",
    draftVersion,
    publishedVersion,
    publishedAt,
    config: validation.config,
  };
}
