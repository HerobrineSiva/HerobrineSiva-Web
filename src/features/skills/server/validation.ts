import type { SkillAdminRecord } from "@/features/skills/server/admin-repository";
import type {
  SkillImportanceValue,
  SkillLevelValue,
  SkillPublicationState,
  SkillVerificationState,
  SkillVisibilityState,
} from "@/features/skills/types";

export const skillCategorySuggestions = [
  "Technical",
  "Creative",
  "Process",
  "Communication",
  "Other",
] as const;

export const skillLevels: readonly SkillLevelValue[] = [
  "exploring",
  "learning",
  "practicing",
  "proficient",
  "advanced",
];

export const skillImportances: readonly SkillImportanceValue[] = [
  "supporting",
  "notable",
  "core",
];

export const skillVerificationStates: readonly SkillVerificationState[] = [
  "draft",
  "pending_verification",
  "verified",
];

export const skillVisibilityStates: readonly SkillVisibilityState[] = [
  "private",
  "unlisted",
  "public",
];

export const skillPublicationStates: readonly SkillPublicationState[] = [
  "draft",
  "published",
  "archived",
];

export type SkillRelationshipInput = {
  related_skill_id: string;
  relationship_type: string;
};

export type SkillFormValues = {
  id?: string;
  slug: string;
  title: string;
  short_description: string;
  full_description: string;
  category: string;
  level: SkillLevelValue;
  importance: SkillImportanceValue;
  verification: SkillVerificationState;
  visibility: SkillVisibilityState;
  publication_state: SkillPublicationState;
  featured: boolean;
  sort_order: number;
  achievement_ids: string[];
  project_ids: string[];
  mission_ids: string[];
  knowledge_note_ids: string[];
  skill_relationships: SkillRelationshipInput[];
};

export type SkillValidation =
  | { success: true; values: SkillFormValues }
  | { success: false; fieldErrors: Partial<Record<keyof SkillFormValues, string>> };

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const maxRelationships = 50;

function readText(
  formData: FormData,
  name: string,
  errors: Partial<Record<keyof SkillFormValues, string>>,
): string {
  const entries = formData.getAll(name);
  if (entries.length > 1 || (entries.length === 1 && typeof entries[0] !== "string")) {
    errors[name as keyof SkillFormValues] = "Enter a valid text value.";
    return "";
  }
  return typeof entries[0] === "string" ? entries[0].trim() : "";
}

function parseCheckbox(
  formData: FormData,
  name: keyof SkillFormValues,
  errors: Partial<Record<keyof SkillFormValues, string>>,
): boolean {
  const entries = formData.getAll(name);
  if (entries.length === 0) return false;
  if (entries.length !== 1 || typeof entries[0] !== "string") {
    errors[name] = "Submit a single valid checkbox value.";
    return false;
  }

  const value = entries[0].trim().toLowerCase();
  if (value === "on" || value === "true" || value === "1") return true;
  if (value === "" || value === "off" || value === "false" || value === "0") {
    return false;
  }

  errors[name] = "Submit a valid checkbox value.";
  return false;
}

function parseIds(
  formData: FormData,
  name: "achievement_ids" | "project_ids" | "mission_ids" | "knowledge_note_ids",
  errors: Partial<Record<keyof SkillFormValues, string>>,
): string[] {
  const entries = formData.getAll(name);
  if (entries.some((entry) => typeof entry !== "string")) {
    errors[name] = "One or more related record identifiers are invalid.";
    return [];
  }

  const ids = entries
    .filter((entry): entry is string => typeof entry === "string")
    .map((id) => id.trim().toLowerCase())
    .filter(Boolean);
  const uniqueIds = [...new Set(ids)];

  if (ids.length > maxRelationships) {
    errors[name] = `Select no more than ${maxRelationships} related records.`;
  } else if (uniqueIds.length !== ids.length) {
    errors[name] = "Duplicate related records are not allowed.";
  } else if (ids.some((id) => !uuidPattern.test(id))) {
    errors[name] = "One or more related record identifiers are invalid.";
  }

  return uniqueIds;
}

function parseSkillRelationships(
  formData: FormData,
  errors: Partial<Record<keyof SkillFormValues, string>>,
): SkillRelationshipInput[] {
  const entries = formData.getAll("skill_relationships");
  if (entries.length > maxRelationships) {
    errors.skill_relationships = `Add no more than ${maxRelationships} skill relationships.`;
    return [];
  }

  const relations: SkillRelationshipInput[] = [];
  for (const entry of entries) {
    if (typeof entry !== "string") {
      errors.skill_relationships = "A skill relationship is invalid.";
      return [];
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(entry);
    } catch {
      errors.skill_relationships = "A skill relationship is invalid.";
      return [];
    }

    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !("related_skill_id" in parsed) ||
      typeof parsed.related_skill_id !== "string" ||
      !("relationship_type" in parsed) ||
      typeof parsed.relationship_type !== "string"
    ) {
      errors.skill_relationships = "A skill relationship is invalid.";
      return [];
    }

    const relatedSkillId = parsed.related_skill_id.trim().toLowerCase();
    const relationshipType = parsed.relationship_type.trim();
    if (!uuidPattern.test(relatedSkillId)) {
      errors.skill_relationships = "Choose a valid related skill.";
      return [];
    }
    if (!relationshipType || relationshipType.length > 120) {
      errors.skill_relationships =
        "Enter a relationship type of at most 120 characters.";
      return [];
    }
    relations.push({
      related_skill_id: relatedSkillId,
      relationship_type: relationshipType,
    });
  }

  const seen = new Set<string>();
  for (const relation of relations) {
    const key = `${relation.related_skill_id}\u0000${relation.relationship_type.toLocaleLowerCase()}`;
    if (seen.has(key)) {
      errors.skill_relationships = "Duplicate skill relationships are not allowed.";
      return [];
    }
    seen.add(key);
  }

  return relations;
}

function isOneOf<T extends readonly string[]>(
  value: string,
  options: T,
): value is T[number] {
  return (options as readonly string[]).includes(value);
}

export function validateSkillForm(formData: FormData): SkillValidation {
  const errors: Partial<Record<keyof SkillFormValues, string>> = {};
  const rawId = readText(formData, "id", errors);
  const id = rawId ? rawId.toLowerCase() : undefined;
  const slug = readText(formData, "slug", errors);
  const title = readText(formData, "title", errors);
  const shortDescription = readText(formData, "short_description", errors);
  const fullDescription = readText(formData, "full_description", errors);
  const category = readText(formData, "category", errors);
  const level = readText(formData, "level", errors);
  const importance = readText(formData, "importance", errors);
  const verification = readText(formData, "verification", errors);
  const visibility = readText(formData, "visibility", errors);
  const publicationState = readText(formData, "publication_state", errors);
  const sortOrderText = readText(formData, "sort_order", errors);
  const featured = parseCheckbox(formData, "featured", errors);
  const achievementIds = parseIds(formData, "achievement_ids", errors);
  const projectIds = parseIds(formData, "project_ids", errors);
  const missionIds = parseIds(formData, "mission_ids", errors);
  const knowledgeNoteIds = parseIds(formData, "knowledge_note_ids", errors);
  const skillRelationships = parseSkillRelationships(formData, errors);

  if (id && !uuidPattern.test(id)) errors.id = "The skill identifier is invalid.";
  if (!slug || slug.length > 120 || !slugPattern.test(slug)) {
    errors.slug = "Use 1–120 lowercase letters, numbers, and single hyphens.";
  }
  if (!title || title.length > 160) {
    errors.title = "Enter a title of at most 160 characters.";
  }
  if (!shortDescription || shortDescription.length > 320) {
    errors.short_description =
      "Enter a short description of at most 320 characters.";
  }
  if (!fullDescription || fullDescription.length > 10000) {
    errors.full_description =
      "Enter a full description of at most 10,000 characters.";
  }
  if (!category || category.length > 80) {
    errors.category = "Enter a category of at most 80 characters.";
  }
  if (!isOneOf(level, skillLevels)) errors.level = "Choose a valid skill level.";
  if (!isOneOf(importance, skillImportances)) {
    errors.importance = "Choose a valid importance.";
  }
  if (!isOneOf(verification, skillVerificationStates)) {
    errors.verification = "Choose a valid verification state.";
  }
  if (!isOneOf(visibility, skillVisibilityStates)) {
    errors.visibility = "Choose a valid visibility.";
  }
  if (!isOneOf(publicationState, skillPublicationStates)) {
    errors.publication_state = "Choose a valid publication state.";
  }

  let sortOrder = 0;
  if (sortOrderText) {
    if (!/^-?\d+$/.test(sortOrderText)) {
      errors.sort_order = "Sort order must be an integer.";
    } else {
      const parsed = Number(sortOrderText);
      if (!Number.isSafeInteger(parsed) || parsed < -100000 || parsed > 100000) {
        errors.sort_order =
          "Sort order must be an integer between -100,000 and 100,000.";
      } else {
        sortOrder = parsed;
      }
    }
  }

  if (id && skillRelationships.some((relation) => relation.related_skill_id === id)) {
    errors.skill_relationships = "A skill cannot be related to itself.";
  }

  if (
    visibility === "public" &&
    publicationState === "published" &&
    isOneOf(verification, skillVerificationStates) &&
    verification !== "verified"
  ) {
    errors.verification =
      "A public skill must be verified before it can be published.";
  }
  if (
    featured &&
    !(
      visibility === "public" &&
      publicationState === "published" &&
      verification === "verified"
    )
  ) {
    errors.featured =
      "Only a verified, public, published skill can be featured.";
  }

  if (Object.keys(errors).length > 0) return { success: false, fieldErrors: errors };

  return {
    success: true,
    values: {
      id,
      slug,
      title,
      short_description: shortDescription,
      full_description: fullDescription,
      category,
      level: level as SkillFormValues["level"],
      importance: importance as SkillFormValues["importance"],
      verification: verification as SkillFormValues["verification"],
      visibility: visibility as SkillFormValues["visibility"],
      publication_state: publicationState as SkillFormValues["publication_state"],
      featured,
      sort_order: sortOrder,
      achievement_ids: achievementIds,
      project_ids: projectIds,
      mission_ids: missionIds,
      knowledge_note_ids: knowledgeNoteIds,
      skill_relationships: skillRelationships,
    },
  };
}

export function skillFormDefaults(record?: SkillAdminRecord): SkillFormValues {
  return {
    ...(record ? { id: record.id } : {}),
    slug: record?.slug ?? "",
    title: record?.title ?? "",
    short_description: record?.short_description ?? "",
    full_description: record?.full_description ?? "",
    category: record?.category ?? skillCategorySuggestions[0],
    level: record?.level ?? "exploring",
    importance: record?.importance ?? "supporting",
    verification: record?.verification ?? "draft",
    visibility: record?.visibility ?? "private",
    publication_state: record?.publication_state ?? "draft",
    featured: record?.featured ?? false,
    sort_order: record?.sort_order ?? 0,
    achievement_ids: record?.achievement_ids ?? [],
    project_ids: record?.project_ids ?? [],
    mission_ids: record?.mission_ids ?? [],
    knowledge_note_ids: record?.knowledge_note_ids ?? [],
    skill_relationships: record?.skill_relationships ?? [],
  };
}
