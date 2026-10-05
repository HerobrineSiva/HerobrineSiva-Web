import "server-only";
import type {
  Achievement,
  AchievementArchiveState,
} from "@/features/achievements/types";
import { listPublicAchievementRelations, listPublicArchiveRecords } from "@/services/database/public-archive";

type RelationRow = {
  achievement_id: string;
  projects?: { id: string; slug: string; title: string } | null;
  certificates?: { id: string; slug: string; title: string } | null;
};

function mapAchievement(row: Record<string, unknown>, projectRows: readonly RelationRow[], certificateRows: readonly RelationRow[]): Achievement {
  const occurredOn = typeof row.occurred_on === "string" ? row.occurred_on : null;
  const verification = row.verification === "verified"
    ? "Verified"
    : row.verification === "pending_verification"
      ? "Pending verification"
      : "Draft";

  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    shortDescription: String(row.short_description),
    fullDescription: String(row.full_description),
    category: String(row.category) as Achievement["category"],
    date: occurredOn,
    year: occurredOn ? Number(occurredOn.slice(0, 4)) : null,
    rarity: String(row.rarity) as Achievement["rarity"],
    importance: String(row.importance) as Achievement["importance"],
    status: verification,
    evidence: [],
    relatedSkills: [],
    relatedProjects: projectRows.flatMap((relation) => relation.projects
      ? [{ id: relation.projects.id, label: relation.projects.title, href: `/projects/${relation.projects.slug}` }]
      : []),
    relatedCertificates: certificateRows.flatMap((relation) => relation.certificates
      ? [{ id: relation.certificates.id, label: relation.certificates.title, href: `/certificates/${relation.certificates.slug}` }]
      : []),
    relatedMissions: [],
    relatedResumeVersions: [],
    featured: row.featured === true,
    visibility: row.visibility === "public" ? "Public" : row.visibility === "unlisted" ? "Unlisted" : "Private",
  };
}

async function getPublicAchievementRecords() {
  const query = await listPublicArchiveRecords("achievements");
  if (query.status !== "ready") {
    return query;
  }

  const relations = await listPublicAchievementRelations(query.rows.map((row) => String(row.id)));
  if (relations.status !== "ready") {
    return { status: "error" as const, reason: "query_failed" as const };
  }

  const projectRows = relations.projects as unknown as readonly RelationRow[];
  const certificateRows = relations.certificates as unknown as readonly RelationRow[];
  const records = query.rows.map((row) => mapAchievement(
    row,
    projectRows.filter((relation) => relation.achievement_id === row.id),
    certificateRows.filter((relation) => relation.achievement_id === row.id),
  ));

  return { status: "ready" as const, records };
}

export async function getPublicAchievements() {
  const result = await getPublicAchievementRecords();
  return result.status === "ready" ? result.records : [];
}

export async function getFeaturedAchievements() {
  return (await getPublicAchievements()).filter((achievement) => achievement.featured);
}

export async function getAchievementBySlug(slug: string) {
  return (await getPublicAchievements()).find((achievement) => achievement.slug === slug);
}

export async function getAchievementArchiveState(): Promise<AchievementArchiveState> {
  const result = await getPublicAchievementRecords();

  if (result.status !== "ready") {
    return { status: "error", message: "The public achievement archive is temporarily unavailable." };
  }

  return result.records.length > 0 ? { status: "success", records: result.records } : { status: "empty" };
}