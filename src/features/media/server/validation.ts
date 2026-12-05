import type { MediaVisibility } from "@/services/storage/server";

export const mediaVisibilityStates: readonly MediaVisibility[] = [
  "private",
  "unlisted",
  "public",
];

export type MediaMetadataValues = {
  id: string;
  alt_text: string | null;
  visibility: MediaVisibility;
};

export type MediaMetadataFieldErrors = Partial<
  Record<"id" | "alt_text" | "visibility", string>
>;

export type MediaMetadataValidation =
  | { success: true; values: MediaMetadataValues }
  | { success: false; fieldErrors: MediaMetadataFieldErrors };

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type MediaMetadataFields = {
  alt_text: string | null;
  visibility: MediaVisibility;
};

export type MediaMetadataFieldsValidation =
  | { success: true; values: MediaMetadataFields }
  | { success: false; fieldErrors: Pick<MediaMetadataFieldErrors, "alt_text" | "visibility"> };

export function validateMediaMetadataFields(
  formData: FormData,
): MediaMetadataFieldsValidation {
  const fieldErrors: Pick<MediaMetadataFieldErrors, "alt_text" | "visibility"> = {};
  const altTextValues = formData.getAll("alt_text");
  const visibilityValues = formData.getAll("visibility");
  const altText = altTextValues.length === 1 && typeof altTextValues[0] === "string"
    ? altTextValues[0].trim()
    : "";
  const visibility = visibilityValues.length === 1 && typeof visibilityValues[0] === "string"
    ? visibilityValues[0]
    : "";

  if (altTextValues.length !== 1 || typeof altTextValues[0] !== "string") {
    fieldErrors.alt_text = "Enter valid alternative text.";
  } else if (altText.length > 500) {
    fieldErrors.alt_text = "Alternative text must be 500 characters or fewer.";
  }
  if (
    visibilityValues.length !== 1 ||
    typeof visibilityValues[0] !== "string" ||
    !mediaVisibilityStates.includes(visibility as MediaVisibility)
  ) {
    fieldErrors.visibility = "Choose a valid visibility.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { success: false, fieldErrors };
  }

  return {
    success: true,
    values: {
      alt_text: altText || null,
      visibility: visibility as MediaVisibility,
    },
  };
}

export function validateMediaMetadata(
  formData: FormData,
): MediaMetadataValidation {
  const fieldErrors: MediaMetadataFieldErrors = {};
  const idValues = formData.getAll("id");
  const id = idValues.length === 1 && typeof idValues[0] === "string"
    ? idValues[0].trim().toLowerCase()
    : "";
  const fields = validateMediaMetadataFields(formData);

  if (!uuidPattern.test(id)) fieldErrors.id = "Choose a valid media record.";
  if (!fields.success) {
    return {
      success: false,
      fieldErrors: { ...fieldErrors, ...fields.fieldErrors },
    };
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { success: false, fieldErrors };
  }

  return {
    success: true,
    values: {
      id,
      ...fields.values,
    },
  };
}
