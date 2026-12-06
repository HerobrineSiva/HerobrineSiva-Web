import type {
  ProjectCategory,
  ProjectCategoryKey,
  ProjectPublicationState,
  ProjectStatus,
  ProjectStatusKey,
  ProjectVisibility,
} from "@/features/projects/types";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const projectStatusOptions: readonly {
  value: ProjectStatusKey;
  label: ProjectStatus;
}[] = [
  { value: "in_progress", label: "In progress" },
  { value: "complete", label: "Complete" },
  { value: "on_hold", label: "On hold" },
];

export const projectCategoryOptions: readonly {
  value: ProjectCategoryKey;
  label: ProjectCategory;
}[] = [
  { value: "web", label: "Web" },
  { value: "learning", label: "Learning" },
  { value: "other", label: "Other" },
];

export const projectVisibilityValues = ["private", "unlisted", "public"] as const;
export const projectPublicationValues = ["draft", "published", "archived"] as const;

export function isProjectUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value.trim());
}

export function isValidProjectSlug(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length >= 1 &&
    value.length <= 120 &&
    SLUG_PATTERN.test(value)
  );
}

export function normalizeProjectSlug(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

export function mapProjectStatusLabel(value: unknown): ProjectStatus {
  if (value === "complete") return "Complete";
  if (value === "on_hold") return "On hold";
  return "In progress";
}

export function mapProjectCategoryLabel(value: unknown): ProjectCategory | null {
  if (value === "web") return "Web";
  if (value === "learning") return "Learning";
  if (value === "other") return "Other";
  return null;
}

function cleanText(value: unknown): string {
  return typeof value === "string" ? value.replace(/\r\n/g, "\n").trim() : "";
}

function validateSafeHttpUrl(value: unknown): { valid: boolean; url: string | null } {
  const raw = cleanText(value);
  if (!raw) return { valid: true, url: null };
  if (raw.length > 500) return { valid: false, url: null };
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return { valid: false, url: null };
    }
    return { valid: true, url: parsed.toString() };
  } catch {
    return { valid: false, url: null };
  }
}

export function parseTechnologiesInput(value: unknown): string[] {
  const items = Array.isArray(value)
    ? value.flatMap((entry) =>
        typeof entry === "string" ? entry.split(",") : [],
      )
    : typeof value === "string"
      ? value.split(",")
      : [];

  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of items) {
    const cleaned = item.trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
  }
  return result;
}

export type ValidatedProjectValues = {
  id?: string;
  slug: string;
  title: string;
  summary: string;
  overview: string;
  status: ProjectStatusKey;
  year: number | null;
  sourceUrl: string | null;
  demoUrl: string | null;
  visibility: ProjectVisibility;
  publicationState: ProjectPublicationState;
  featured: boolean;
  sortOrder: number;
  categories: readonly ProjectCategoryKey[];
  technologies: readonly string[];
  challenge: string | null;
  approach: string | null;
  outcome: string | null;
  lessonsLearned: string | null;
  mediaIds: readonly string[];
};

export type ProjectValidationResult =
  | { success: true; values: ValidatedProjectValues }
  | { success: false; message: string; fieldErrors: Record<string, string> };

export function validateProjectInput(input: unknown): ProjectValidationResult {
  if (typeof input !== "object" || input === null) {
    return {
      success: false,
      message: "Project details are missing.",
      fieldErrors: { title: "Enter project details." },
    };
  }

  const record = input as Record<string, unknown>;
  const fieldErrors: Record<string, string> = {};

  const rawId = cleanText(record.id);
  const id = rawId || undefined;
  if (id && !isProjectUuid(id)) {
    fieldErrors.id = "Invalid project identifier.";
  }

  const title = cleanText(record.title);
  if (!title || title.length > 160) {
    fieldErrors.title = "Title must be between 1 and 160 characters.";
  }

  const rawSlug = cleanText(record.slug);
  const slug = rawSlug ? rawSlug.toLowerCase() : normalizeProjectSlug(title);
  if (!isValidProjectSlug(slug)) {
    fieldErrors.slug =
      "Slug must contain lowercase letters, numbers, and single hyphens only.";
  }

  const summary = cleanText(record.summary);
  if (!summary || summary.length > 320) {
    fieldErrors.summary = "Summary must be between 1 and 320 characters.";
  }

  const overview = cleanText(record.overview);
  if (!overview || overview.length > 10000) {
    fieldErrors.overview = "Overview must be between 1 and 10,000 characters.";
  }

  const status = cleanText(record.status) as ProjectStatusKey;
  if (!projectStatusOptions.some((option) => option.value === status)) {
    fieldErrors.status = "Choose a valid project status.";
  }

  const rawYear = cleanText(record.year);
  let year: number | null = null;
  if (rawYear) {
    const parsedYear = Number(rawYear);
    if (!Number.isInteger(parsedYear) || parsedYear < 1900 || parsedYear > 9999) {
      fieldErrors.year = "Year must be a 4-digit number between 1900 and 9999.";
    } else {
      year = parsedYear;
    }
  }

  const sourceCheck = validateSafeHttpUrl(record.sourceUrl);
  if (!sourceCheck.valid) {
    fieldErrors.sourceUrl = "Source URL must be a valid http(s) link.";
  }

  const demoCheck = validateSafeHttpUrl(record.demoUrl);
  if (!demoCheck.valid) {
    fieldErrors.demoUrl = "Demo URL must be a valid http(s) link.";
  }

  const visibility = cleanText(record.visibility) as ProjectVisibility;
  if (!projectVisibilityValues.includes(visibility)) {
    fieldErrors.visibility = "Choose a valid visibility state.";
  }

  const publicationState = cleanText(
    record.publicationState,
  ) as ProjectPublicationState;
  if (!projectPublicationValues.includes(publicationState)) {
    fieldErrors.publicationState = "Choose a valid publication status.";
  }

  if (publicationState === "published" && visibility !== "public") {
    fieldErrors.visibility =
      "Published projects must have public visibility.";
  }

  const featured =
    record.featured === true || record.featured === "on" || record.featured === "true";

  const rawSortOrder = cleanText(record.sortOrder);
  let sortOrder = 0;
  if (rawSortOrder) {
    const parsedOrder = Number(rawSortOrder);
    if (!Number.isInteger(parsedOrder) || parsedOrder < 0 || parsedOrder > 9999) {
      fieldErrors.sortOrder = "Sort order must be an integer between 0 and 9999.";
    } else {
      sortOrder = parsedOrder;
    }
  } else if (typeof record.sortOrder === "number" && Number.isInteger(record.sortOrder)) {
    if (record.sortOrder < 0 || record.sortOrder > 9999) {
      fieldErrors.sortOrder = "Sort order must be an integer between 0 and 9999.";
    } else {
      sortOrder = record.sortOrder;
    }
  }

  const rawCategories = Array.isArray(record.categories) ? record.categories : [];
  const categories = [
    ...new Set(
      rawCategories
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim().toLowerCase()),
    ),
  ] as ProjectCategoryKey[];
  if (
    categories.some(
      (cat) => !projectCategoryOptions.some((option) => option.value === cat),
    )
  ) {
    fieldErrors.categories = "Choose valid project categories.";
  }

  const technologies = parseTechnologiesInput(record.technologies);
  if (technologies.length > 24 || technologies.some((tech) => tech.length > 60)) {
    fieldErrors.technologies =
      "Add up to 24 technologies, each 60 characters or fewer.";
  }

  const challenge = cleanText(record.challenge) || null;
  const approach = cleanText(record.approach) || null;
  const outcome = cleanText(record.outcome) || null;
  const lessonsLearned = cleanText(record.lessonsLearned) || null;
  for (const [key, value] of [
    ["challenge", challenge],
    ["approach", approach],
    ["outcome", outcome],
    ["lessonsLearned", lessonsLearned],
  ] as const) {
    if (value && value.length > 5000) {
      fieldErrors[key] = "Case study sections must be 5,000 characters or fewer.";
    }
  }

  const rawMediaIds = Array.isArray(record.mediaIds) ? record.mediaIds : [];
  const mediaIds = rawMediaIds
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  if (
    mediaIds.length > 6 ||
    mediaIds.some((value) => !isProjectUuid(value)) ||
    new Set(mediaIds).size !== mediaIds.length
  ) {
    fieldErrors.mediaIds = "Choose up to six distinct, valid images.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      success: false,
      message: "Review the highlighted project fields.",
      fieldErrors,
    };
  }

  return {
    success: true,
    values: {
      ...(id ? { id } : {}),
      slug,
      title,
      summary,
      overview,
      status,
      year,
      sourceUrl: sourceCheck.url,
      demoUrl: demoCheck.url,
      visibility,
      publicationState,
      featured,
      sortOrder,
      categories,
      technologies,
      challenge,
      approach,
      outcome,
      lessonsLearned,
      mediaIds,
    },
  };
}
