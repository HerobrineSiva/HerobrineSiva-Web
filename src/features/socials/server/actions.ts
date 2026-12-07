"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/features/auth/server/access";
import { requireFreshAdminMfa } from "@/features/auth/server/fresh-mfa";
import { findSocialProfileId } from "@/features/socials/server/admin-repository";
import {
  socialLinkPlatformFromUrl,
  validateSocialLinkForm,
  type SocialLinkFieldErrors,
} from "@/features/socials/server/validation";
import { getAdminSupabaseClient } from "@/services/database/server";

export type SocialLinkActionResult =
  | { status: "success"; message: string }
  | {
      status: "invalid" | "unavailable" | "error";
      message: string;
      fieldErrors?: SocialLinkFieldErrors;
    };

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function revalidateSocialPages() {
  revalidatePath("/admin/socials");
  revalidatePath("/profile");
}

function getDatabaseError(status: "unavailable" | "error"): SocialLinkActionResult {
  return status === "unavailable"
    ? {
        status,
        message: "Social link storage is unavailable. No changes were made.",
      }
    : { status, message: "Social links could not be saved. No changes were made." };
}

export async function initializeOwnerProfileAction(
  code: unknown,
): Promise<SocialLinkActionResult> {
  const mfa = await requireFreshAdminMfa([code], "/admin/socials");

  if (mfa.status !== "verified") {
    return { status: mfa.status, message: mfa.message };
  }
  if (mfa.session.role !== "owner") {
    return {
      status: "error",
      message: "Only the authenticated owner can connect the owner profile.",
    };
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") return getDatabaseError(database.status);

  const { data, error } = await database.client.rpc(
    "initialize_owner_profile",
  );
  if (error) {
    const codeValue =
      typeof error === "object" && error !== null
        ? Reflect.get(error, "code")
        : null;
    const errorCode =
      typeof codeValue === "string" && /^[A-Z0-9_]{2,20}$/i.test(codeValue)
        ? codeValue.toUpperCase()
        : null;
    return {
      status: "error",
      message:
        errorCode === "PGRST202"
          ? "Owner profile initialization is not installed yet. No records were changed."
          : errorCode === "42501"
            ? "Database authorization rejected owner profile initialization. No records were changed."
            : errorCode === "23505" || errorCode === "23514"
              ? "A conflicting owner profile or association needs review. No records were changed."
              : `Owner profile initialization failed${errorCode ? ` (${errorCode})` : ""}. No records were changed.`,
    };
  }
  if (typeof data !== "string" || !UUID_PATTERN.test(data)) {
    return {
      status: "error",
      message: "Owner profile initialization returned an invalid result.",
    };
  }

  revalidateSocialPages();
  return {
    status: "success",
    message: "The existing public profile is connected to the owner account.",
  };
}

export async function createSocialLinkAction(
  formData: FormData,
): Promise<SocialLinkActionResult> {
  const session = await requireAdmin("/admin/socials");
  const validation = validateSocialLinkForm(formData, "create");
  if (!validation.success) {
    return {
      status: "invalid",
      message: "Review the highlighted social link fields.",
      fieldErrors: validation.fieldErrors,
    };
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") return getDatabaseError(database.status);

  const profile = await findSocialProfileId(
    database.client,
    session.subject,
  );
  if (profile.status !== "ready") {
    return {
      status: "error",
      message:
        profile.status === "missing"
          ? "The public profile record was not found. No link was added."
          : "The public profile could not be checked. No link was added.",
    };
  }

  const orderResult = await database.client
    .from("identity_links")
    .select("sort_order")
    .eq("profile_id", profile.id)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (orderResult.error) {
    return {
      status: "error",
      message: "The existing link order could not be checked. No link was added.",
    };
  }
  const sortOrder =
    typeof orderResult.data?.sort_order === "number" &&
    Number.isFinite(orderResult.data.sort_order)
      ? orderResult.data.sort_order + 1
      : 0;

  const { data, error } = await database.client
    .from("identity_links")
    .insert({
      profile_id: profile.id,
      label: validation.values.label,
      platform: socialLinkPlatformFromUrl(validation.values.url),
      url: validation.values.url,
      visibility: validation.values.visibility,
      sort_order: sortOrder,
    })
    .select("id")
    .single();
  if (error || !data) {
    return {
      status: "error",
      message: "The social link could not be added. No records were changed.",
    };
  }

  revalidateSocialPages();
  return { status: "success", message: "Social link added." };
}

export async function updateSocialLinkAction(
  id: string,
  formData: FormData,
): Promise<SocialLinkActionResult> {
  const mfa = await requireFreshAdminMfa(
    formData.getAll("mfa_code"),
    "/admin/socials",
  );
  if (mfa.status !== "verified") {
    return { status: mfa.status, message: mfa.message };
  }

  if (!UUID_PATTERN.test(id)) {
    return {
      status: "invalid",
      message: "The social link identifier is invalid.",
    };
  }
  const validation = validateSocialLinkForm(formData, "update");
  if (!validation.success) {
    return {
      status: "invalid",
      message: "Review the highlighted social link fields.",
      fieldErrors: validation.fieldErrors,
    };
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") return getDatabaseError(database.status);
  const profile = await findSocialProfileId(
    database.client,
    mfa.session.subject,
  );
  if (profile.status !== "ready") {
    return {
      status: "error",
      message: "The social link could not be matched to the owner profile.",
    };
  }

  const existing = await database.client
    .from("identity_links")
    .select("url")
    .eq("id", id)
    .eq("profile_id", profile.id)
    .maybeSingle();
  if (existing.error || !existing.data) {
    return { status: "error", message: "The social link was not found." };
  }

  const payload = {
    label: validation.values.label,
    url: validation.values.url,
    visibility: validation.values.visibility,
    ...(typeof existing.data.url === "string" &&
    socialLinkPlatformFromUrlSafe(existing.data.url) ===
      socialLinkPlatformFromUrl(validation.values.url)
      ? {}
      : { platform: socialLinkPlatformFromUrl(validation.values.url) }),
  };
  const { data, error } = await database.client
    .from("identity_links")
    .update(payload)
    .eq("id", id)
    .eq("profile_id", profile.id)
    .select("id")
    .maybeSingle();
  if (error || !data) {
    return {
      status: "error",
      message: "The social link could not be updated. No records were changed.",
    };
  }

  revalidateSocialPages();
  return { status: "success", message: "Social link updated." };
}

function socialLinkPlatformFromUrlSafe(value: string): string | null {
  try {
    return socialLinkPlatformFromUrl(value);
  } catch {
    return null;
  }
}

export async function deleteSocialLinkAction(
  id: string,
  code: unknown,
): Promise<SocialLinkActionResult> {
  const mfa = await requireFreshAdminMfa([code], "/admin/socials");

  if (mfa.status !== "verified") {
    return { status: mfa.status, message: mfa.message };
  }
  if (!UUID_PATTERN.test(id)) {
    return {
      status: "invalid",
      message: "The social link identifier is invalid.",
    };
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") return getDatabaseError(database.status);
  const profile = await findSocialProfileId(
    database.client,
    mfa.session.subject,
  );
  if (profile.status !== "ready") {
    return {
      status: "error",
      message: "The social link could not be matched to the owner profile.",
    };
  }

  const { data, error } = await database.client
    .from("identity_links")
    .delete()
    .eq("id", id)
    .eq("profile_id", profile.id)
    .select("id")
    .maybeSingle();
  if (error || !data) {
    return {
      status: "error",
      message: "The social link could not be deleted. No records were changed.",
    };
  }

  revalidateSocialPages();
  return { status: "success", message: "Social link deleted." };
}
