import {
  knowledgeIconIds,
  knowledgePublicationStates,
  knowledgeResourceTypes,
  knowledgeVisibilities,
  type KnowledgeIconId,
  type KnowledgeNoteSaveInput,
  type KnowledgePublicationState,
  type KnowledgeReferenceInput,
  type KnowledgeResourceType,
  type KnowledgeVisibility,
} from "@/features/knowledge/types";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CONTROL_CHARS_PATTERN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

const TITLE_MAX = 160;
const SLUG_MAX = 120;
const DESCRIPTION_MAX = 400;
const BODY_MAX = 20000;
const URL_MAX = 2048;
const MAX_REFERENCES = 50;

export type KnowledgeValidationResult =
  | { success: true; values: KnowledgeNoteSaveInput }
  | { success: false; message: string; fieldErrors: Record<string, string> };

function cleanText(value: unknown, multiline = false): string {
  if (typeof value !== "string") return "";
  const stripped = value.replace(CONTROL_CHARS_PATTERN, "");
  return multiline
    ? stripped.replace(/\r\n/g, "\n").trim()
    : stripped.replace(/\s+/g, " ").trim();
}

export function isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value.trim());
}

export function validateKnowledgeSlug(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (
    normalized.length === 0 ||
    normalized.length > SLUG_MAX ||
    !SLUG_PATTERN.test(normalized)
  ) {
    return null;
  }
  return normalized;
}

export function slugifyKnowledgeTitle(title: string): string {
  const slug = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX)
    .replace(/-+$/g, "");
  return slug || "branch";
}

export function normalizeKnowledgeReferenceUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > URL_MAX) return null;

  try {
    const url = new URL(trimmed);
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validateKnowledgeNoteInput(
  raw: unknown,
): KnowledgeValidationResult {
  if (!isRecord(raw)) {
    return {
      success: false,
      message: "Invalid knowledge branch payload.",
      fieldErrors: { root: "Submit a valid branch object." },
    };
  }

  const fieldErrors: Record<string, string> = {};

  const rawId = typeof raw.id === "string" ? raw.id.trim().toLowerCase() : "";
  const id = rawId ? rawId : undefined;
  if (id && !UUID_PATTERN.test(id)) {
    fieldErrors.id = "The branch identifier is invalid.";
  }

  let parentId: string | null = null;
  if (raw.parentId !== null && raw.parentId !== undefined && raw.parentId !== "") {
    if (typeof raw.parentId !== "string" || !UUID_PATTERN.test(raw.parentId.trim())) {
      fieldErrors.parentId = "Choose a valid parent branch.";
    } else {
      parentId = raw.parentId.trim().toLowerCase();
    }
  }

  if (id && parentId && id === parentId) {
    fieldErrors.parentId = "A branch cannot be its own parent.";
  }

  const title = cleanText(raw.title);
  if (!title) {
    fieldErrors.title = "Enter a branch name.";
  } else if (title.length > TITLE_MAX) {
    fieldErrors.title = `Branch name must be ${TITLE_MAX} characters or fewer.`;
  }

  const slug = validateKnowledgeSlug(raw.slug);
  if (!slug) {
    fieldErrors.slug =
      "Use 1–120 lowercase letters, numbers, and single hyphens for the slug.";
  }

  const descriptionText = cleanText(raw.description, true);
  if (descriptionText.length > DESCRIPTION_MAX) {
    fieldErrors.description = `Description must be ${DESCRIPTION_MAX} characters or fewer.`;
  }

  let icon: KnowledgeIconId | null = null;
  if (raw.icon !== null && raw.icon !== undefined && raw.icon !== "") {
    if (
      typeof raw.icon !== "string" ||
      !knowledgeIconIds.includes(raw.icon as KnowledgeIconId)
    ) {
      fieldErrors.icon = "Choose a supported branch icon.";
    } else {
      icon = raw.icon as KnowledgeIconId;
    }
  }

  const body = cleanText(raw.body, true);
  if (body.length > BODY_MAX) {
    fieldErrors.body = `Content must be ${BODY_MAX} characters or fewer.`;
  }

  const visibility = knowledgeVisibilities.includes(
    raw.visibility as KnowledgeVisibility,
  )
    ? (raw.visibility as KnowledgeVisibility)
    : null;
  if (!visibility) {
    fieldErrors.visibility = "Choose a valid visibility.";
  }

  const publicationState = knowledgePublicationStates.includes(
    raw.publicationState as KnowledgePublicationState,
  )
    ? (raw.publicationState as KnowledgePublicationState)
    : null;
  if (!publicationState) {
    fieldErrors.publicationState = "Choose a valid publication state.";
  }

  const sortOrderRaw = raw.sortOrder ?? 0;
  let sortOrder = 0;
  if (
    typeof sortOrderRaw !== "number" ||
    !Number.isSafeInteger(sortOrderRaw) ||
    sortOrderRaw < -100000 ||
    sortOrderRaw > 100000
  ) {
    fieldErrors.sortOrder = "Sort order must be an integer between -100,000 and 100,000.";
  } else {
    sortOrder = sortOrderRaw;
  }

  const references: KnowledgeReferenceInput[] = [];
  const rawRefs = raw.references ?? [];
  if (!Array.isArray(rawRefs)) {
    fieldErrors.references = "References must be a list.";
  } else if (rawRefs.length > MAX_REFERENCES) {
    fieldErrors.references = `Add no more than ${MAX_REFERENCES} references per branch.`;
  } else {
    rawRefs.forEach((entry, index) => {
      if (!isRecord(entry)) {
        fieldErrors[`references.${index}`] = "Invalid reference entry.";
        return;
      }

      const refIdRaw =
        typeof entry.id === "string" ? entry.id.trim().toLowerCase() : "";
      const refId = refIdRaw || undefined;
      if (refId && !UUID_PATTERN.test(refId)) {
        fieldErrors[`references.${index}.id`] = "Invalid reference identifier.";
      }

      const refTitle = cleanText(entry.title);
      if (!refTitle || refTitle.length > TITLE_MAX) {
        fieldErrors[`references.${index}.title`] =
          "Enter a reference title of 1–160 characters.";
      }

      const normalizedUrl = normalizeKnowledgeReferenceUrl(entry.url);
      if (!normalizedUrl) {
        fieldErrors[`references.${index}.url`] =
          "Enter an absolute HTTP or HTTPS URL without embedded credentials.";
      }

      const resourceType = knowledgeResourceTypes.includes(
        entry.resourceType as KnowledgeResourceType,
      )
        ? (entry.resourceType as KnowledgeResourceType)
        : null;
      if (!resourceType) {
        fieldErrors[`references.${index}.resourceType`] =
          "Choose a valid resource type.";
      }

      if (refTitle && normalizedUrl && resourceType) {
        references.push({
          ...(refId ? { id: refId } : {}),
          title: refTitle,
          url: normalizedUrl,
          resourceType,
          sortOrder: index,
        });
      }
    });
  }

  if (Object.keys(fieldErrors).length > 0 || !slug || !visibility || !publicationState) {
    return {
      success: false,
      message: "Review the highlighted knowledge branch fields.",
      fieldErrors,
    };
  }

  return {
    success: true,
    values: {
      ...(id ? { id } : {}),
      parentId,
      slug,
      title,
      description: descriptionText || null,
      icon,
      body,
      visibility,
      publicationState,
      sortOrder,
      references,
    },
  };
}
