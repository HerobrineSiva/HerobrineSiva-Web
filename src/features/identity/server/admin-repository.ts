import "server-only";
import { requireAdmin } from "@/features/auth/server/access";
import {
  createDefaultProfileStudioConfig,
  type ProfileStudioConfig,
} from "@/features/identity/config";
import {
  parseProfileStudioConfig,
  serializeStudioConfigForCompare,
} from "@/features/identity/validation";
import { ownerProfileIdentity } from "@/features/profile/identity";
import { resolveOwnerCanonicalProfile } from "@/features/profile/server/canonical-profile";
import type {
  PublicSocialLink,
  PublicSocialLinksResult,
} from "@/features/profile/server/public-social-links";
import { normalizeSocialLinkUrl } from "@/features/socials/server/validation";
import { getAdminSupabaseClient } from "@/services/database/server";
import { createAdminSignedUrl, STORAGE_BUCKET } from "@/services/storage/server";

export type AvatarMediaPreview = {
  mediaId: string;
  signedUrl: string;
  expiresAt: number;
  filename: string;
  mimeType: string;
  byteSize: number;
};

export type IdentityStudioReadyData = {
  status: "ready";
  profileId: string;
  slug: string;
  draftConfig: ProfileStudioConfig;
  publishedConfig: ProfileStudioConfig | null;
  draftAvatar: AvatarMediaPreview | null;
  publishedAvatar: AvatarMediaPreview | null;
  draftVersion: number;
  publishedVersion: number;
  publishedAt: string | null;
  hasUnpublishedChanges: boolean;
  publicSocialLinks: PublicSocialLinksResult;
};

export type IdentityStudioData =
  | IdentityStudioReadyData
  | {
      status:
        | "forbidden"
        | "profile_missing"
        | "migration_missing"
        | "unavailable"
        | "error";
    };

type AdminClient = Extract<
  Awaited<ReturnType<typeof getAdminSupabaseClient>>,
  { status: "available" }
>["client"];

function isMissingRelationError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const code = Reflect.get(error, "code");
  return code === "PGRST205" || code === "42P01";
}

async function resolveAdminAvatarPreview(
  client: AdminClient,
  mediaId: string | null,
): Promise<AvatarMediaPreview | null> {
  if (!mediaId) return null;

  const { data, error } = await client
    .from("media")
    .select("id,storage_bucket,storage_path,original_filename,mime_type,byte_size,media_type,state")
    .eq("id", mediaId)
    .maybeSingle();

  if (
    error ||
    !data ||
    data.storage_bucket !== STORAGE_BUCKET ||
    data.media_type !== "image" ||
    data.state !== "ready" ||
    typeof data.storage_path !== "string"
  ) {
    return null;
  }

  const signed = await createAdminSignedUrl(data.storage_path, 900);
  if (!signed.success) return null;

  return {
    mediaId: String(data.id),
    signedUrl: signed.signedUrl,
    expiresAt: signed.expiresAt,
    filename:
      typeof data.original_filename === "string"
        ? data.original_filename
        : "avatar",
    mimeType:
      typeof data.mime_type === "string" ? data.mime_type : "image/webp",
    byteSize: typeof data.byte_size === "number" ? data.byte_size : 0,
  };
}

async function loadPublicLinksForPreview(
  client: AdminClient,
  profileId: string,
): Promise<PublicSocialLinksResult> {
  const result = await client
    .from("identity_links")
    .select("id,label,platform,url,sort_order")
    .eq("profile_id", profileId)
    .eq("visibility", "public")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (result.error || !Array.isArray(result.data)) {
    return { status: "error" };
  }

  const links: PublicSocialLink[] = [];
  for (const row of result.data) {
    if (typeof row !== "object" || row === null) continue;
    const record = row as Record<string, unknown>;
    const id = typeof record.id === "string" ? record.id : "";
    const label = typeof record.label === "string" ? record.label.trim() : "";
    const platform =
      typeof record.platform === "string" ? record.platform.trim() : "";
    const url = normalizeSocialLinkUrl(record.url);
    const sortOrder = record.sort_order;
    if (
      id &&
      label &&
      platform &&
      url &&
      typeof sortOrder === "number" &&
      Number.isFinite(sortOrder)
    ) {
      links.push({ id, label, platform, url, sortOrder });
    }
  }

  return { status: "ready", links };
}

export async function getIdentityStudioData(): Promise<IdentityStudioData> {
  const session = await requireAdmin("/admin/identity");
  if (session.role !== "owner") {
    return { status: "forbidden" };
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return { status: database.status };
  }

  const ownerProfile = await resolveOwnerCanonicalProfile(
    database.client,
    session.subject,
  );
  if (ownerProfile.status === "missing") {
    return { status: "profile_missing" };
  }
  if (ownerProfile.status !== "ready") {
    return { status: "error" };
  }

  const profileResult = await database.client
    .from("profiles")
    .select("id,slug,display_name,biography")
    .eq("id", ownerProfile.id)
    .maybeSingle();

  if (profileResult.error || !profileResult.data) {
    return { status: "error" };
  }

  const fallbackOverrides = {
    displayName:
      typeof profileResult.data.display_name === "string" &&
      profileResult.data.display_name.trim().length > 0
        ? profileResult.data.display_name.trim()
        : ownerProfileIdentity.displayName,
    biography:
      typeof profileResult.data.biography === "string"
        ? profileResult.data.biography
        : "",
  };

  const studioResult = await database.client
    .from("profile_studio_configs")
    .select(
      "profile_id,draft_config,published_config,draft_avatar_media_id,published_avatar_media_id,draft_version,published_version,published_at",
    )
    .eq("profile_id", ownerProfile.id)
    .maybeSingle();

  if (studioResult.error) {
    if (isMissingRelationError(studioResult.error)) {
      return { status: "migration_missing" };
    }
    return { status: "error" };
  }

  const row = studioResult.data;
  const draftConfig = row
    ? parseProfileStudioConfig(row.draft_config, fallbackOverrides)
    : createDefaultProfileStudioConfig(fallbackOverrides);
  const publishedConfig =
    row && row.published_config !== null && row.published_config !== undefined
      ? parseProfileStudioConfig(row.published_config, fallbackOverrides)
      : null;

  const draftAvatarMediaId =
    row && typeof row.draft_avatar_media_id === "string"
      ? row.draft_avatar_media_id
      : null;
  const publishedAvatarMediaId =
    row && typeof row.published_avatar_media_id === "string"
      ? row.published_avatar_media_id
      : null;

  const [draftAvatar, publishedAvatar, publicSocialLinks] = await Promise.all([
    resolveAdminAvatarPreview(database.client, draftAvatarMediaId),
    publishedAvatarMediaId && publishedAvatarMediaId === draftAvatarMediaId
      ? Promise.resolve(null)
      : resolveAdminAvatarPreview(database.client, publishedAvatarMediaId),
    loadPublicLinksForPreview(database.client, ownerProfile.id),
  ]);

  const effectivePublishedAvatar =
    publishedAvatarMediaId && publishedAvatarMediaId === draftAvatarMediaId
      ? draftAvatar
      : publishedAvatar;

  const draftVersion =
    row && typeof row.draft_version === "number" ? row.draft_version : 0;
  const publishedVersion =
    row && typeof row.published_version === "number" ? row.published_version : 0;
  const publishedAt =
    row && typeof row.published_at === "string" ? row.published_at : null;

  const configDiffers = publishedConfig
    ? serializeStudioConfigForCompare(draftConfig) !==
      serializeStudioConfigForCompare(publishedConfig)
    : draftVersion > 0;
  const avatarDiffers = draftAvatarMediaId !== publishedAvatarMediaId;

  return {
    status: "ready",
    profileId: ownerProfile.id,
    slug:
      typeof profileResult.data.slug === "string"
        ? profileResult.data.slug
        : ownerProfileIdentity.slug,
    draftConfig,
    publishedConfig,
    draftAvatar,
    publishedAvatar: effectivePublishedAvatar,
    draftVersion,
    publishedVersion,
    publishedAt,
    hasUnpublishedChanges: configDiffers || avatarDiffers,
    publicSocialLinks,
  };
}
