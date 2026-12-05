import "server-only";
import { getPublicSupabaseClient } from "@/services/database/server";
import { normalizeSocialLinkUrl } from "@/features/socials/server/validation";
import { resolveCanonicalProfile } from "@/features/profile/server/canonical-profile";

export type PublicSocialLink = {
  id: string;
  label: string;
  platform: string;
  url: string;
  sortOrder: number;
};

export type PublicSocialLinksResult =
  | { status: "ready"; links: readonly PublicSocialLink[] }
  | { status: "unavailable" | "error" };

function toPublicSocialLink(value: unknown): PublicSocialLink | null {
  if (typeof value !== "object" || value === null) return null;

  const row = value as Record<string, unknown>;
  const id = typeof row.id === "string" ? row.id : "";
  const label = typeof row.label === "string" ? row.label.trim() : "";
  const platform = typeof row.platform === "string" ? row.platform.trim() : "";
  const url = normalizeSocialLinkUrl(row.url);
  const sortOrder = row.sort_order;

  if (
    !id ||
    !label ||
    !platform ||
    !url ||
    typeof sortOrder !== "number" ||
    !Number.isFinite(sortOrder)
  ) {
    return null;
  }

  return { id, label, platform, url, sortOrder };
}

export async function listPublicSocialLinks(): Promise<PublicSocialLinksResult> {
  const database = getPublicSupabaseClient();
  if (database.status !== "available") {
    return { status: database.status };
  }

  const profile = await resolveCanonicalProfile(database.client, {
    requirePublic: true,
  });
  if (profile.status === "error" || profile.status === "mismatch") {
    return { status: "error" };
  }
  if (profile.status === "missing") {
    return { status: "ready", links: [] };
  }

  // RLS enforces public link visibility and the parent profile's publication state.
  const linksResult = await database.client
    .from("identity_links")
    .select("id,label,platform,url,sort_order")
    .eq("profile_id", profile.id)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (linksResult.error) return { status: "error" };

  const rows: unknown[] = Array.isArray(linksResult.data) ? linksResult.data : [];
  return {
    status: "ready",
    links: rows.flatMap((row) => {
      const link = toPublicSocialLink(row);
      return link ? [link] : [];
    }),
  };
}
