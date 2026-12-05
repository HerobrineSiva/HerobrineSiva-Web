import "server-only";
import {
  createDefaultProfileStudioConfig,
  type ProfileStudioConfig,
} from "@/features/identity/config";
import { parseProfileStudioConfig } from "@/features/identity/validation";
import { ownerProfileIdentity } from "@/features/profile/identity";
import { getPublicSupabaseClient } from "@/services/database/server";
import { STORAGE_BUCKET } from "@/services/storage/server";

export type PublicProfileStudioResult =
  | {
      status: "ready";
      profileId: string | null;
      config: ProfileStudioConfig;
      avatarUrl: string | null;
      publishedVersion: number;
    }
  | { status: "unavailable" | "error" };

type PublicStudioRpcRow = {
  profile_id?: unknown;
  slug?: unknown;
  display_name?: unknown;
  biography?: unknown;
  published_config?: unknown;
  published_version?: unknown;
  avatar_storage_path?: unknown;
};

/**
 * Loads the published Identity Studio profile configuration and signed public avatar URL.
 * Falls back safely to the legacy public `profiles` row + default studio config if the
 * Identity Studio migration is not installed yet or no published config exists yet.
 */
export async function getPublicProfileStudio(): Promise<PublicProfileStudioResult> {
  const database = getPublicSupabaseClient();
  if (database.status !== "available") {
    return {
      status: "ready",
      profileId: null,
      config: createDefaultProfileStudioConfig(),
      avatarUrl: null,
      publishedVersion: 0,
    };
  }

  const rpcResult = await database.client.rpc("get_public_profile_studio");
  if (!rpcResult.error) {
    const rows = Array.isArray(rpcResult.data)
      ? (rpcResult.data as PublicStudioRpcRow[])
      : [];
    const row = rows[0] ?? null;

    if (!row || typeof row.profile_id !== "string") {
      return {
        status: "ready",
        profileId: null,
        config: createDefaultProfileStudioConfig(),
        avatarUrl: null,
        publishedVersion: 0,
      };
    }

    const displayName =
      typeof row.display_name === "string" && row.display_name.trim().length > 0
        ? row.display_name.trim()
        : ownerProfileIdentity.displayName;
    const biography = typeof row.biography === "string" ? row.biography : "";
    const config = parseProfileStudioConfig(row.published_config, {
      displayName,
      biography,
    });
    const publishedVersion =
      typeof row.published_version === "number" && Number.isFinite(row.published_version)
        ? row.published_version
        : 0;

    let avatarUrl: string | null = null;
    if (
      typeof row.avatar_storage_path === "string" &&
      row.avatar_storage_path.trim().length > 0
    ) {
      const signed = await database.client.storage
        .from(STORAGE_BUCKET)
        .createSignedUrl(row.avatar_storage_path, 300);
      if (!signed.error && signed.data?.signedUrl) {
        avatarUrl = signed.data.signedUrl;
      }
    }

    return {
      status: "ready",
      profileId: row.profile_id,
      config,
      avatarUrl,
      publishedVersion,
    };
  }

  // Backward-compatible fallback when migration 20261205000000_identity_studio.sql
  // has not been applied yet: read the existing public.profiles row if present.
  const profileResult = await database.client
    .from("profiles")
    .select("id,slug,display_name,biography")
    .eq("slug", ownerProfileIdentity.slug)
    .eq("visibility", "public")
    .eq("publication_state", "published")
    .maybeSingle();

  if (profileResult.error || !profileResult.data) {
    return {
      status: "ready",
      profileId: null,
      config: createDefaultProfileStudioConfig(),
      avatarUrl: null,
      publishedVersion: 0,
    };
  }

  const displayName =
    typeof profileResult.data.display_name === "string" &&
    profileResult.data.display_name.trim().length > 0
      ? profileResult.data.display_name.trim()
      : ownerProfileIdentity.displayName;
  const biography =
    typeof profileResult.data.biography === "string"
      ? profileResult.data.biography
      : "";

  return {
    status: "ready",
    profileId:
      typeof profileResult.data.id === "string" ? profileResult.data.id : null,
    config: createDefaultProfileStudioConfig({ displayName, biography }),
    avatarUrl: null,
    publishedVersion: 0,
  };
}
