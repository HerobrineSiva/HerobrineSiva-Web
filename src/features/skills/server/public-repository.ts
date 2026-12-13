import "server-only";
import { getPublicSupabaseClient } from "@/services/database/server";
import type {
  Skill,
  SkillImportance,
  SkillLevel,
  SkillRelation,
  SkillStatus,
  SkillVisibility,
} from "@/features/skills/types";

export type PublicSkillsResult =
  | { status: "ready"; skills: readonly Skill[] }
  | { status: "unavailable" | "error" };

export type PublicSkillDetailResult =
  | { status: "ready"; skill: Skill }
  | { status: "not_found" | "unavailable" | "error" };

const skillColumns =
  "id,slug,title,short_description,full_description,category,level,importance,verification,visibility,publication_state,featured,sort_order,created_at,updated_at";
const skillSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
type PublicClient = Extract<
  ReturnType<typeof getPublicSupabaseClient>,
  { status: "available" }
>["client"];

const levelLabels: Record<string, SkillLevel> = {
  exploring: "Exploring",
  learning: "Learning",
  practicing: "Practicing",
  proficient: "Proficient",
  advanced: "Advanced",
};

const importanceLabels: Record<string, SkillImportance> = {
  supporting: "Supporting",
  notable: "Notable",
  core: "Core",
};

const verificationLabels: Record<string, SkillStatus> = {
  draft: "Draft",
  pending_verification: "Pending verification",
  verified: "Verified",
};

const visibilityLabels: Record<string, SkillVisibility> = {
  private: "Private",
  unlisted: "Unlisted",
  public: "Public",
};

function readRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
    && !Array.isArray(value);
}

function readRows(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value
        .filter(readRecord)
    : [];
}

function readString(row: Record<string, unknown>, key: string): string | null {
  const value = row[key];
  return typeof value === "string" ? value : null;
}

function mapSkillRow(value: unknown): Skill | null {
  if (!readRecord(value)) return null;
  const row = value;

  const id = readString(row, "id");
  const slug = readString(row, "slug");
  const title = readString(row, "title");
  const shortDescription = readString(row, "short_description");
  const fullDescription = readString(row, "full_description");
  const category = readString(row, "category");
  const level = levelLabels[String(row.level)];
  const importance = importanceLabels[String(row.importance)];
  const status = verificationLabels[String(row.verification)];
  const visibility = visibilityLabels[String(row.visibility)];
  const publicationState = row.publication_state;
  const createdAt = readString(row, "created_at");
  const updatedAt = readString(row, "updated_at");

  if (
    !id ||
    !slug ||
    !title ||
    shortDescription === null ||
    fullDescription === null ||
    category === null ||
    !level ||
    !importance ||
    !status ||
    !visibility ||
    (publicationState !== "draft" &&
      publicationState !== "published" &&
      publicationState !== "archived") ||
    createdAt === null ||
    updatedAt === null ||
    typeof row.sort_order !== "number"
  ) {
    return null;
  }

  return {
    id,
    slug,
    title,
    shortDescription,
    fullDescription,
    category,
    level,
    importance,
    status,
    visibility,
    publicationState,
    featured: row.featured === true,
    tags: [],
    relatedProjects: [],
    relatedAchievements: [],
    relatedCertificates: [],
    relatedMissions: [],
    relatedKnowledgeEntries: [],
    createdAt,
    updatedAt,
  };
}

function logPublicSkillError(operation: string, error: unknown) {
  const record = readRecord(error) ? error : null;
  console.error(`[skills] ${operation} failed`, {
    code: record ? readString(record, "code") : null,
    message: record ? readString(record, "message") : null,
    details: record ? readString(record, "details") : null,
    hint: record ? readString(record, "hint") : null,
  });
}

function publicSkillQuery(client: PublicClient) {
  return client
    .from("skills")
    .select(skillColumns)
    .eq("verification", "verified")
    .eq("visibility", "public")
    .eq("publication_state", "published");
}

export async function getPublicSkills(): Promise<PublicSkillsResult> {
  const database = getPublicSupabaseClient();
  if (database.status !== "available") return { status: "unavailable" };

  try {
    const result = await publicSkillQuery(database.client)
      .order("sort_order", { ascending: true })
      .order("title", { ascending: true })
      .order("id", { ascending: true });

    if (result.error) {
      logPublicSkillError("Public skills query", result.error);
      return { status: "error" };
    }

    const skills: Skill[] = [];
    for (const row of result.data ?? []) {
      const mapped = mapSkillRow(row);
      if (!mapped) {
        logPublicSkillError("Public skills mapping", new Error("Invalid skill row"));
        return { status: "error" };
      }
      skills.push(mapped);
    }

    return { status: "ready", skills };
  } catch (error) {
    logPublicSkillError("Public skills query", error);
    return { status: "error" };
  }
}

type PublicRelationGroup = {
  relationTable:
    | "achievement_skills"
    | "project_skills"
    | "certificate_skills"
    | "skill_missions"
    | "skill_knowledge_notes";
  relationColumn:
    | "achievement_id"
    | "project_id"
    | "certificate_id"
    | "mission_id"
    | "knowledge_note_id";
  entityTable:
    | "achievements"
    | "projects"
    | "certificates"
    | "missions"
    | "knowledge_notes";
  hrefPrefix: string | null;
  requiresVerification: boolean;
  resultKey:
    | "relatedAchievements"
    | "relatedProjects"
    | "relatedCertificates"
    | "relatedMissions"
    | "relatedKnowledgeEntries";
};

const relationGroups: readonly PublicRelationGroup[] = [
  {
    relationTable: "achievement_skills",
    relationColumn: "achievement_id",
    entityTable: "achievements",
    hrefPrefix: "/achievements",
    requiresVerification: true,
    resultKey: "relatedAchievements",
  },
  {
    relationTable: "project_skills",
    relationColumn: "project_id",
    entityTable: "projects",
    hrefPrefix: "/projects",
    requiresVerification: false,
    resultKey: "relatedProjects",
  },
  {
    relationTable: "certificate_skills",
    relationColumn: "certificate_id",
    entityTable: "certificates",
    hrefPrefix: "/certificates",
    requiresVerification: true,
    resultKey: "relatedCertificates",
  },
  {
    relationTable: "skill_missions",
    relationColumn: "mission_id",
    entityTable: "missions",
    hrefPrefix: null,
    requiresVerification: false,
    resultKey: "relatedMissions",
  },
  {
    relationTable: "skill_knowledge_notes",
    relationColumn: "knowledge_note_id",
    entityTable: "knowledge_notes",
    hrefPrefix: "/knowledge",
    requiresVerification: false,
    resultKey: "relatedKnowledgeEntries",
  },
];

type SkillRelationGroupResult =
  | { status: "ready"; relations: Partial<Record<PublicRelationGroup["resultKey"], SkillRelation[]>> }
  | { status: "error" };

async function getPublicSkillRelations(
  client: PublicClient,
  skillId: string,
): Promise<SkillRelationGroupResult> {
  const relationRows = await Promise.all(
    relationGroups.map((group) =>
      client
        .from(group.relationTable)
        .select(group.relationColumn)
        .eq("skill_id", skillId),
    ),
  );

  if (relationRows.some((result) => result.error)) {
    const failedResult = relationRows.find((result) => result.error);
    logPublicSkillError("Public skill relationships query", failedResult?.error);
    return { status: "error" };
  }

  const relations: Partial<Record<PublicRelationGroup["resultKey"], SkillRelation[]>> = {};
  const entityResults = await Promise.all(
    relationGroups.map(async (group, index) => {
      const ids = readRows(relationRows[index].data)
        .map((row) => readString(row, group.relationColumn))
        .filter((id): id is string => id !== null);
      if (ids.length === 0) return { group, data: [], error: null };

      let query = client
        .from(group.entityTable)
        .select("id,slug,title")
        .in("id", ids)
        .eq("visibility", "public")
        .eq("publication_state", "published");
      if (group.requiresVerification) {
        query = query.eq("verification", "verified");
      }

      const result = await query;
      return { group, data: result.data, error: result.error };
    }),
  );

  const failedEntityResult = entityResults.find((result) => result.error);
  if (failedEntityResult) {
    logPublicSkillError("Public related records query", failedEntityResult.error);
    return { status: "error" };
  }

  for (const result of entityResults) {
    relations[result.group.resultKey] = readRows(result.data).flatMap((row) => {
      const id = readString(row, "id");
      const slug = readString(row, "slug");
      const label = readString(row, "title");
      if (!id || !slug || !label) return [];
      return [{
        id,
        label,
        ...(result.group.hrefPrefix
          ? { href: `${result.group.hrefPrefix}/${encodeURIComponent(slug)}` }
          : {}),
      }];
    });
  }

  return { status: "ready", relations };
}

export async function getPublicSkillBySlug(
  slug: string,
): Promise<PublicSkillDetailResult> {
  if (!slug || slug.length > 120 || !skillSlugPattern.test(slug)) {
    return { status: "not_found" };
  }

  const database = getPublicSupabaseClient();
  if (database.status !== "available") return { status: "unavailable" };

  try {
    const result = await publicSkillQuery(database.client)
      .eq("slug", slug)
      .maybeSingle();

    if (result.error) {
      logPublicSkillError("Public skill detail query", result.error);
      return { status: "error" };
    }
    if (!result.data) return { status: "not_found" };

    const mapped = mapSkillRow(result.data);
    if (!mapped) {
      logPublicSkillError("Public skill detail mapping", new Error("Invalid skill row"));
      return { status: "error" };
    }

    const relations = await getPublicSkillRelations(database.client, mapped.id);
    if (relations.status !== "ready") return { status: "error" };

    return {
      status: "ready",
      skill: { ...mapped, ...relations.relations },
    };
  } catch (error) {
    logPublicSkillError("Public skill detail query", error);
    return { status: "error" };
  }
}
