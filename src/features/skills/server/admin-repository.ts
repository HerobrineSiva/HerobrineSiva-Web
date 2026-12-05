import "server-only";
import { requireAdmin } from "@/features/auth/server/access";
import { getAdminSupabaseClient } from "@/services/database/server";
import type {
  SkillImportanceValue,
  SkillLevelValue,
  SkillPublicationState,
  SkillVerificationState,
  SkillVisibilityState,
} from "@/features/skills/types";

const adminPageSize = 1000;

type SkillDatabaseRow = {
  id: string;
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
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

type NamedOptionRow = { id: string; title: string };
type SkillMembershipRow = { skill_id: string };
type AchievementLinkRow = SkillMembershipRow & { achievement_id: string };
type ProjectLinkRow = SkillMembershipRow & { project_id: string };
type MissionLinkRow = SkillMembershipRow & { mission_id: string };
type KnowledgeNoteLinkRow = SkillMembershipRow & { knowledge_note_id: string };
type SkillRelationshipRow = SkillMembershipRow & {
  related_skill_id: string;
  relationship_type: string;
};

type PagedResult<Row> = {
  data: Row[] | null;
  error: unknown;
  count: number | null;
};

type LoadAllRowsResult<Row> =
  | { success: true; rows: Row[] }
  | { success: false };

export type SkillAdminRelationship = {
  related_skill_id: string;
  relationship_type: string;
};

export type SkillAdminRecord = SkillDatabaseRow & {
  achievement_ids: string[];
  project_ids: string[];
  mission_ids: string[];
  knowledge_note_ids: string[];
  skill_relationships: SkillAdminRelationship[];
};

export type SkillAdminOption = { id: string; label: string };

export type SkillAdminData =
  | {
      status: "ready";
      records: readonly SkillAdminRecord[];
      achievements: readonly SkillAdminOption[];
      projects: readonly SkillAdminOption[];
      missions: readonly SkillAdminOption[];
      knowledgeNotes: readonly SkillAdminOption[];
    }
  | { status: "unavailable" | "error" };

const skillColumns =
  "id,slug,title,short_description,full_description,category,level,importance,verification,visibility,publication_state,featured,sort_order,published_at,created_at,updated_at";

async function loadAllRows<Row>(
  getPage: (from: number, to: number) => PromiseLike<PagedResult<Row>>,
): Promise<LoadAllRowsResult<Row>> {
  const rows: Row[] = [];
  let expectedCount: number | null = null;
  let from = 0;

  while (true) {
    const result = await getPage(from, from + adminPageSize - 1);
    if (
      result.error ||
      result.count === null ||
      result.count < 0 ||
      !Number.isInteger(result.count)
    ) {
      return { success: false };
    }

    if (expectedCount === null) {
      expectedCount = result.count;
    } else if (result.count !== expectedCount) {
      return { success: false };
    }

    const page = result.data ?? [];
    const expectedPageSize = Math.min(adminPageSize, expectedCount - from);
    if (page.length !== expectedPageSize) return { success: false };

    rows.push(...page);
    if (rows.length === expectedCount) return { success: true, rows };
    from += adminPageSize;
  }
}

function groupRows<Row extends SkillMembershipRow>(
  rows: readonly Row[],
): ReadonlyMap<string, Row[]> {
  const rowsBySkillId = new Map<string, Row[]>();
  for (const row of rows) {
    const matchingRows = rowsBySkillId.get(row.skill_id);
    if (matchingRows) matchingRows.push(row);
    else rowsBySkillId.set(row.skill_id, [row]);
  }
  return rowsBySkillId;
}

export async function getAdminSkillData(): Promise<SkillAdminData> {
  await requireAdmin("/admin/skills");
  const database = await getAdminSupabaseClient();

  if (database.status !== "available") {
    return { status: database.status === "unavailable" ? "unavailable" : "error" };
  }

  const [
    skills,
    achievements,
    projects,
    missions,
    knowledgeNotes,
    achievementLinks,
    projectLinks,
    missionLinks,
    knowledgeNoteLinks,
    skillLinks,
  ] = await Promise.all([
    loadAllRows<SkillDatabaseRow>((from, to) =>
      database.client
        .from("skills")
        .select(skillColumns, { count: "exact" })
        .order("sort_order")
        .order("title")
        .order("id")
        .range(from, to),
    ),
    loadAllRows<NamedOptionRow>((from, to) =>
      database.client
        .from("achievements")
        .select("id,title", { count: "exact" })
        .order("title")
        .order("id")
        .range(from, to),
    ),
    loadAllRows<NamedOptionRow>((from, to) =>
      database.client
        .from("projects")
        .select("id,title", { count: "exact" })
        .order("title")
        .order("id")
        .range(from, to),
    ),
    loadAllRows<NamedOptionRow>((from, to) =>
      database.client
        .from("missions")
        .select("id,title", { count: "exact" })
        .order("title")
        .order("id")
        .range(from, to),
    ),
    loadAllRows<NamedOptionRow>((from, to) =>
      database.client
        .from("knowledge_notes")
        .select("id,title", { count: "exact" })
        .order("title")
        .order("id")
        .range(from, to),
    ),
    loadAllRows<AchievementLinkRow>((from, to) =>
      database.client
        .from("achievement_skills")
        .select("skill_id,achievement_id", { count: "exact" })
        .order("skill_id")
        .order("achievement_id")
        .range(from, to),
    ),
    loadAllRows<ProjectLinkRow>((from, to) =>
      database.client
        .from("project_skills")
        .select("skill_id,project_id", { count: "exact" })
        .order("skill_id")
        .order("project_id")
        .range(from, to),
    ),
    loadAllRows<MissionLinkRow>((from, to) =>
      database.client
        .from("skill_missions")
        .select("skill_id,mission_id", { count: "exact" })
        .order("skill_id")
        .order("mission_id")
        .range(from, to),
    ),
    loadAllRows<KnowledgeNoteLinkRow>((from, to) =>
      database.client
        .from("skill_knowledge_notes")
        .select("skill_id,knowledge_note_id", { count: "exact" })
        .order("skill_id")
        .order("knowledge_note_id")
        .range(from, to),
    ),
    loadAllRows<SkillRelationshipRow>((from, to) =>
      database.client
        .from("skill_relationships")
        .select("skill_id,related_skill_id,relationship_type", {
          count: "exact",
        })
        .order("skill_id")
        .order("related_skill_id")
        .order("relationship_type")
        .range(from, to),
    ),
  ]);

  if (
    !skills.success ||
    !achievements.success ||
    !projects.success ||
    !missions.success ||
    !knowledgeNotes.success ||
    !achievementLinks.success ||
    !projectLinks.success ||
    !missionLinks.success ||
    !knowledgeNoteLinks.success ||
    !skillLinks.success
  ) {
    return { status: "error" };
  }

  const achievementIdsBySkillId = groupRows(achievementLinks.rows);
  const projectIdsBySkillId = groupRows(projectLinks.rows);
  const missionIdsBySkillId = groupRows(missionLinks.rows);
  const knowledgeNoteIdsBySkillId = groupRows(knowledgeNoteLinks.rows);
  const skillLinksBySkillId = groupRows(skillLinks.rows);

  return {
    status: "ready",
    records: skills.rows.map((skill) => ({
      ...skill,
      achievement_ids: (achievementIdsBySkillId.get(skill.id) ?? []).map(
        ({ achievement_id }) => achievement_id,
      ),
      project_ids: (projectIdsBySkillId.get(skill.id) ?? []).map(
        ({ project_id }) => project_id,
      ),
      mission_ids: (missionIdsBySkillId.get(skill.id) ?? []).map(
        ({ mission_id }) => mission_id,
      ),
      knowledge_note_ids: (
        knowledgeNoteIdsBySkillId.get(skill.id) ?? []
      ).map(({ knowledge_note_id }) => knowledge_note_id),
      skill_relationships: (skillLinksBySkillId.get(skill.id) ?? []).map(
        ({ related_skill_id, relationship_type }) => ({
          related_skill_id,
          relationship_type,
        }),
      ),
    })),
    achievements: achievements.rows.map(({ id, title }) => ({
      id,
      label: title,
    })),
    projects: projects.rows.map(({ id, title }) => ({ id, label: title })),
    missions: missions.rows.map(({ id, title }) => ({ id, label: title })),
    knowledgeNotes: knowledgeNotes.rows.map(({ id, title }) => ({
      id,
      label: title,
    })),
  };
}

export { skillColumns };
