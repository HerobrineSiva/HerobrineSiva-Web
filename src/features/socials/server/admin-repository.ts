import "server-only";
import { requireAdmin } from "@/features/auth/server/access";
import { getAdminSupabaseClient } from "@/services/database/server";
import { resolveOwnerCanonicalProfile } from "@/features/profile/server/canonical-profile";
import type { SocialLinkVisibility } from "@/features/socials/server/validation";

type AdminClient = Extract<
  Awaited<ReturnType<typeof getAdminSupabaseClient>>,
  { status: "available" }
>["client"];

export type AdminSocialLink = {
  id: string;
  label: string;
  url: string;
  visibility: SocialLinkVisibility;
  sortOrder: number;
};

export type AdminSocialLinksData =
  | { status: "ready"; links: readonly AdminSocialLink[] }
  | { status: "profile_missing" | "unavailable" | "error" };

export type SocialProfileResult = Awaited<
  ReturnType<typeof resolveOwnerCanonicalProfile>
>;

const VISIBILITIES = new Set<SocialLinkVisibility>([
  "private",
  "unlisted",
  "public",
]);

export async function findSocialProfileId(
  client: AdminClient,
  ownerUserId: string,
): Promise<SocialProfileResult> {
  return resolveOwnerCanonicalProfile(client, ownerUserId);
}

function toAdminSocialLink(value: unknown): AdminSocialLink | null {
  if (typeof value !== "object" || value === null) return null;

  const row = value as Record<string, unknown>;
  if (
    typeof row.id !== "string" ||
    typeof row.label !== "string" ||
    typeof row.url !== "string" ||
    typeof row.visibility !== "string" ||
    !VISIBILITIES.has(row.visibility as SocialLinkVisibility) ||
    typeof row.sort_order !== "number" ||
    !Number.isFinite(row.sort_order)
  ) {
    return null;
  }

  return {
    id: row.id,
    label: row.label,
    url: row.url,
    visibility: row.visibility as SocialLinkVisibility,
    sortOrder: row.sort_order,
  };
}

export async function getAdminSocialLinks(): Promise<AdminSocialLinksData> {
  const session = await requireAdmin("/admin/socials");
  const database = await getAdminSupabaseClient();
  if (database.status !== "available") return { status: database.status };

  const profile = await findSocialProfileId(
    database.client,
    session.subject,
  );
  if (profile.status === "missing") return { status: "profile_missing" };
  if (profile.status !== "ready") return { status: "error" };

  const result = await database.client
    .from("identity_links")
    .select("id,label,url,visibility,sort_order")
    .eq("profile_id", profile.id)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (result.error || !Array.isArray(result.data)) return { status: "error" };
  const links: AdminSocialLink[] = [];
  for (const row of result.data) {
    const link = toAdminSocialLink(row);
    if (!link) return { status: "error" };
    links.push(link);
  }

  return { status: "ready", links };
}
