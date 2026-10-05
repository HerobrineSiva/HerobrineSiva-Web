import type { AchievementAdminRow } from "@/features/achievements/server/admin-repository";

export const achievementCategories = ["Learning", "Building", "Community", "Personal"] as const;
export const achievementImportances = ["Supporting", "Notable", "Major"] as const;
export const achievementRarities = ["Common", "Uncommon", "Rare", "Epic", "Legendary"] as const;
export const verificationStates = ["draft", "pending_verification", "verified"] as const;
export const visibilityStates = ["private", "unlisted", "public"] as const;
export const publicationStates = ["draft", "published", "archived"] as const;

export type AchievementFormValues = {
  id?: string;
  slug: string;
  title: string;
  short_description: string;
  full_description: string;
  category: (typeof achievementCategories)[number];
  occurred_on: string | null;
  importance: (typeof achievementImportances)[number];
  rarity: (typeof achievementRarities)[number];
  verification: (typeof verificationStates)[number];
  visibility: (typeof visibilityStates)[number];
  publication_state: (typeof publicationStates)[number];
  featured: boolean;
  project_ids: string[];
  certificate_ids: string[];
  skill_ids: string[];
  mission_ids: string[];
  resume_version_ids: string[];
  tag_ids: string[];
  media_ids: string[];
};

export type AchievementValidation =
  | { success: true; values: AchievementFormValues }
  | { success: false; fieldErrors: Partial<Record<keyof AchievementFormValues, string>> };

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function formString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function formIds(formData: FormData, name: string) {
  return [...new Set(formData.getAll(name).filter((value): value is string => typeof value === "string" && value !== ""))];
}

function isOneOf<T extends readonly string[]>(value: string, options: T): value is T[number] {
  return options.includes(value);
}

export function validateAchievementForm(formData: FormData): AchievementValidation {
  const errors: Partial<Record<keyof AchievementFormValues, string>> = {};
  const id = formString(formData, "id") || undefined;
  const slug = formString(formData, "slug");
  const title = formString(formData, "title");
  const shortDescription = formString(formData, "short_description");
  const fullDescription = formString(formData, "full_description");
  const category = formString(formData, "category");
  const occurredOn = formString(formData, "occurred_on");
  const importance = formString(formData, "importance");
  const rarity = formString(formData, "rarity");
  const verification = formString(formData, "verification");
  const visibility = formString(formData, "visibility");
  const publicationState = formString(formData, "publication_state");
  const featured = formData.get("featured") === "on";
  const projectIds = formIds(formData, "project_ids");
  const certificateIds = formIds(formData, "certificate_ids");
  const skillIds = formIds(formData, "skill_ids");
  const missionIds = formIds(formData, "mission_ids");
  const resumeVersionIds = formIds(formData, "resume_version_ids");
  const tagIds = formIds(formData, "tag_ids");
  const mediaIds = formIds(formData, "media_ids");

  if (id && !uuidPattern.test(id)) errors.id = "The achievement identifier is invalid.";
  if (!slug || slug.length > 120 || !slugPattern.test(slug)) {
    errors.slug = "Use 1–120 lowercase letters, numbers, and single hyphens.";
  }
  if (!title || title.length > 160) errors.title = "Enter a title of at most 160 characters.";
  if (!shortDescription || shortDescription.length > 320) {
    errors.short_description = "Enter a short description of at most 320 characters.";
  }
  if (!fullDescription || fullDescription.length > 10000) {
    errors.full_description = "Enter a full description of at most 10,000 characters.";
  }
  if (!isOneOf(category, achievementCategories)) errors.category = "Choose a valid category.";
  if (!isOneOf(importance, achievementImportances)) errors.importance = "Choose a valid importance.";
  if (!isOneOf(rarity, achievementRarities)) errors.rarity = "Choose a valid rarity.";
  if (!isOneOf(verification, verificationStates)) errors.verification = "Choose a valid verification state.";
  if (!isOneOf(visibility, visibilityStates)) errors.visibility = "Choose a valid visibility.";
  if (!isOneOf(publicationState, publicationStates)) errors.publication_state = "Choose a valid publication state.";
  if (occurredOn) {
    const parsedDate = new Date(`${occurredOn}T00:00:00Z`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(occurredOn) ||
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== occurredOn
    ) {
      errors.occurred_on = "Enter a valid date.";
    }
  }

  if (visibility === "public" && publicationState === "published" && verification !== "verified") {
    errors.verification = "A public achievement must be verified before it can be published.";
  }
  if (featured && !(visibility === "public" && publicationState === "published" && verification === "verified")) {
    errors.featured = "Only a verified, public, published achievement can be featured.";
  }

  const relationships = [projectIds, certificateIds, skillIds, missionIds, resumeVersionIds, tagIds, mediaIds];
  if (relationships.some((ids) => ids.length > 20 || ids.some((value) => !uuidPattern.test(value)))) {
    errors.id = "One or more related record identifiers are invalid.";
  }

  if (Object.keys(errors).length > 0) {
    return { success: false, fieldErrors: errors };
  }

  return {
    success: true,
    values: {
      id,
      slug,
      title,
      short_description: shortDescription,
      full_description: fullDescription,
      category: category as AchievementFormValues["category"],
      occurred_on: occurredOn || null,
      importance: importance as AchievementFormValues["importance"],
      rarity: rarity as AchievementFormValues["rarity"],
      verification: verification as AchievementFormValues["verification"],
      visibility: visibility as AchievementFormValues["visibility"],
      publication_state: publicationState as AchievementFormValues["publication_state"],
      featured,
      project_ids: projectIds,
      certificate_ids: certificateIds,
      skill_ids: skillIds,
      mission_ids: missionIds,
      resume_version_ids: resumeVersionIds,
      tag_ids: tagIds,
      media_ids: mediaIds,
    },
  };
}

export function achievementFormDefaults(record?: AchievementAdminRow): AchievementFormValues {
  return {
    ...(record ? { id: record.id } : {}),
    slug: record?.slug ?? "",
    title: record?.title ?? "",
    short_description: record?.short_description ?? "",
    full_description: record?.full_description ?? "",
    category: (record?.category as AchievementFormValues["category"]) ?? "Learning",
    occurred_on: record?.occurred_on ?? null,
    importance: (record?.importance as AchievementFormValues["importance"]) ?? "Supporting",
    rarity: (record?.rarity as AchievementFormValues["rarity"]) ?? "Common",
    verification: record?.verification ?? "draft",
    visibility: record?.visibility ?? "private",
    publication_state: record?.publication_state ?? "draft",
    featured: record?.featured ?? false,
    project_ids: record?.project_ids ?? [],
    certificate_ids: record?.certificate_ids ?? [],
    skill_ids: record?.skill_ids ?? [],
    mission_ids: record?.mission_ids ?? [],
    resume_version_ids: record?.resume_version_ids ?? [],
    tag_ids: record?.tag_ids ?? [],
    media_ids: record?.media_ids ?? [],
  };
}