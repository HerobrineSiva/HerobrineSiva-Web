import "server-only";
import { requireAdmin } from "@/features/auth/server/access";
import { getAdminSupabaseClient } from "@/services/database/server";

export type AchievementAdminRow = {
  id: string;
  slug: string;
  title: string;
  short_description: string;
  full_description: string;
  category: string;
  occurred_on: string | null;
  importance: string;
  rarity: string;
  verification: "draft" | "pending_verification" | "verified";
  visibility: "private" | "unlisted" | "public";
  publication_state: "draft" | "published" | "archived";
  featured: boolean;
  created_at: string;
  updated_at: string;
  project_ids: string[];
  certificate_ids: string[];
  skill_ids: string[];
  mission_ids: string[];
  resume_version_ids: string[];
  tag_ids: string[];
  media_ids: string[];
};

export type AchievementAdminOption = { id: string; label: string };

export type AchievementAdminData =
  | {
      status: "ready";
      records: readonly AchievementAdminRow[];
      projects: readonly AchievementAdminOption[];
      certificates: readonly AchievementAdminOption[];
      skills: readonly AchievementAdminOption[];
      missions: readonly AchievementAdminOption[];
      resumeVersions: readonly AchievementAdminOption[];
      tags: readonly AchievementAdminOption[];
      media: readonly AchievementAdminOption[];
    }
  | { status: "unavailable" | "error" };

const achievementColumns =
  "id,slug,title,short_description,full_description,category,occurred_on,importance,rarity,verification,visibility,publication_state,featured,created_at,updated_at";

export async function getAdminAchievementData(): Promise<AchievementAdminData> {
  await requireAdmin("/admin/achievements");
  const database = await getAdminSupabaseClient();

  if (database.status !== "available") {
    return { status: database.status === "unavailable" ? "unavailable" : "error" };
  }

  const [
    achievementResult,
    projectResult,
    certificateResult,
    skillResult,
    missionResult,
    resumeResult,
    tagResult,
    mediaResult,
    projectLinks,
    certificateLinks,
    skillLinks,
    missionLinks,
    resumeLinks,
    tagLinks,
    mediaLinks,
  ] = await Promise.all([
    database.client.from("achievements").select(achievementColumns).order("updated_at", { ascending: false }),
    database.client.from("projects").select("id,title").order("title"),
    database.client.from("certificates").select("id,title").order("title"),
    database.client.from("skills").select("id,title").order("title"),
    database.client.from("missions").select("id,title").order("title"),
    database.client.from("resume_versions").select("id,title,version_number").order("created_at", { ascending: false }),
    database.client.from("tags").select("id,label").order("label"),
    database.client.from("media").select("id,original_filename,state").eq("state", "ready").order("original_filename"),
    database.client.from("achievement_projects").select("achievement_id,project_id"),
    database.client.from("certificate_achievements").select("achievement_id,certificate_id"),
    database.client.from("achievement_skills").select("achievement_id,skill_id"),
    database.client.from("achievement_missions").select("achievement_id,mission_id"),
    database.client.from("achievement_resume_versions").select("achievement_id,resume_version_id"),
    database.client.from("achievement_tags").select("achievement_id,tag_id"),
    database.client.from("achievement_media").select("achievement_id,media_id"),
  ]);

  if (
    achievementResult.error ||
    projectResult.error ||
    certificateResult.error ||
    skillResult.error ||
    missionResult.error ||
    resumeResult.error ||
    tagResult.error ||
    mediaResult.error ||
    projectLinks.error ||
    certificateLinks.error ||
    skillLinks.error ||
    missionLinks.error ||
    resumeLinks.error ||
    tagLinks.error ||
    mediaLinks.error
  ) {
    return { status: "error" };
  }

  const records = (achievementResult.data ?? []).map((record) => ({
    ...record,
    project_ids: (projectLinks.data ?? [])
      .filter((relation) => relation.achievement_id === record.id)
      .map((relation) => relation.project_id),
    certificate_ids: (certificateLinks.data ?? [])
      .filter((relation) => relation.achievement_id === record.id)
      .map((relation) => relation.certificate_id),
    skill_ids: (skillLinks.data ?? [])
      .filter((relation) => relation.achievement_id === record.id)
      .map((relation) => relation.skill_id),
    mission_ids: (missionLinks.data ?? [])
      .filter((relation) => relation.achievement_id === record.id)
      .map((relation) => relation.mission_id),
    resume_version_ids: (resumeLinks.data ?? [])
      .filter((relation) => relation.achievement_id === record.id)
      .map((relation) => relation.resume_version_id),
    tag_ids: (tagLinks.data ?? [])
      .filter((relation) => relation.achievement_id === record.id)
      .map((relation) => relation.tag_id),
    media_ids: (mediaLinks.data ?? [])
      .filter((relation) => relation.achievement_id === record.id)
      .map((relation) => relation.media_id),
  })) as AchievementAdminRow[];

  return {
    status: "ready",
    records,
    projects: (projectResult.data ?? []).map((item) => ({ id: item.id, label: item.title })),
    certificates: (certificateResult.data ?? []).map((item) => ({ id: item.id, label: item.title })),
    skills: (skillResult.data ?? []).map((item) => ({ id: item.id, label: item.title })),
    missions: (missionResult.data ?? []).map((item) => ({ id: item.id, label: item.title })),
    resumeVersions: (resumeResult.data ?? []).map((item) => ({ id: item.id, label: `${item.title} / v${item.version_number}` })),
    tags: (tagResult.data ?? []).map((item) => ({ id: item.id, label: item.label })),
    media: (mediaResult.data ?? []).map((item) => ({
      id: item.id,
      label: item.original_filename,
    })),
  };
}

export { achievementColumns };