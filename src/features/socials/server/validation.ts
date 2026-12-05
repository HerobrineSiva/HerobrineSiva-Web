export const socialLinkVisibilities = ["public", "private", "unlisted"] as const;

export type SocialLinkVisibility = (typeof socialLinkVisibilities)[number];
export type SocialLinkFormValues = {
  label: string;
  url: string;
  visibility: SocialLinkVisibility;
};
export type SocialLinkFieldErrors = Partial<
  Record<"title" | "url" | "visibility", string>
>;
export type SocialLinkValidationResult =
  | { success: true; values: SocialLinkFormValues }
  | { success: false; fieldErrors: SocialLinkFieldErrors };

const TITLE_LIMIT = 160;
const URL_LIMIT = 2048;

export function normalizeSocialLinkUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.trim().length > URL_LIMIT) return null;

  try {
    const url = new URL(value.trim());
    if (
      (url.protocol !== "https:" && url.protocol !== "http:") ||
      !url.hostname ||
      url.username ||
      url.password
    ) {
      return null;
    }

    return url.toString();
  } catch {
    return null;
  }
}

export function socialLinkPlatformFromUrl(value: string): string {
  return new URL(value).hostname.replace(/^www\./i, "");
}

function readSingleString(formData: FormData, key: string): string | null {
  const entries = formData.getAll(key);
  return entries.length === 1 && typeof entries[0] === "string"
    ? entries[0].trim()
    : null;
}

export function validateSocialLinkForm(
  formData: FormData,
  mode: "create" | "update",
): SocialLinkValidationResult {
  const title = readSingleString(formData, "title");
  const urlValue = readSingleString(formData, "url");
  const visibilityValue = readSingleString(formData, "visibility");
  const url = normalizeSocialLinkUrl(urlValue);
  const allowedVisibilities =
    mode === "create"
      ? (["public", "private"] as const)
      : socialLinkVisibilities;
  const visibility = allowedVisibilities.find(
    (candidate) => candidate === visibilityValue,
  );
  const fieldErrors: SocialLinkFieldErrors = {};

  if (!title) {
    fieldErrors.title = "Enter a link title.";
  } else if (title.length > TITLE_LIMIT) {
    fieldErrors.title = `Use no more than ${TITLE_LIMIT} characters.`;
  }

  if (!url) {
    fieldErrors.url =
      "Enter an absolute HTTP or HTTPS URL without embedded credentials.";
  }

  if (!visibility) {
    fieldErrors.visibility =
      mode === "create"
        ? "Choose Public or Private visibility."
        : "Choose a supported visibility.";
  }

  if (Object.keys(fieldErrors).length > 0 || !url || !title || !visibility) {
    return { success: false, fieldErrors };
  }

  return {
    success: true,
    values: {
      label: title,
      url,
      visibility,
    },
  };
}
