import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ownerProfileIdentity } from "@/features/profile/identity";

export type CanonicalProfileResult =
  | { status: "ready"; id: string }
  | { status: "missing" }
  | { status: "mismatch" }
  | { status: "error" };

export type OwnerCanonicalProfileResult =
  | { status: "ready"; id: string }
  | { status: "missing" }
  | { status: "mismatch" }
  | { status: "conflict" }
  | { status: "error" };

/** Resolves the canonical profile row; its UUID is never inferred from another ID. */
export async function resolveCanonicalProfile(
  client: SupabaseClient,
  options: { requirePublic: boolean },
): Promise<CanonicalProfileResult> {
  let query = client
    .from("profiles")
    .select("id,slug,display_name")
    .eq("slug", ownerProfileIdentity.slug);

  if (options.requirePublic) {
    query = query.eq("visibility", "public").eq("publication_state", "published");
  }

  const result = await query.maybeSingle();
  if (result.error) return { status: "error" };
  if (!result.data || typeof result.data.id !== "string") {
    return { status: "missing" };
  }
  if (
    result.data.slug !== ownerProfileIdentity.slug ||
    typeof result.data.display_name !== "string" ||
    result.data.display_name.trim().length === 0
  ) {
    return { status: "mismatch" };
  }

  return { status: "ready", id: result.data.id };
}

/** Resolves the canonical profile and proves that the authenticated user owns it. */
export async function resolveOwnerCanonicalProfile(
  client: SupabaseClient,
  ownerUserId: string,
): Promise<OwnerCanonicalProfileResult> {
  const association = await client
    .from("profile_owners")
    .select("profile_id")
    .eq("user_id", ownerUserId)
    .maybeSingle();

  if (association.error) return { status: "error" };
  if (typeof association.data?.profile_id !== "string") {
    return { status: "missing" };
  }

  const canonicalProfile = await resolveCanonicalProfile(client, {
    requirePublic: false,
  });
  if (canonicalProfile.status !== "ready") return canonicalProfile;
  if (association.data.profile_id !== canonicalProfile.id) {
    return { status: "conflict" };
  }

  return canonicalProfile;
}
