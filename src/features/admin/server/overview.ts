import "server-only";
import { requireAdmin } from "@/features/auth/server/access";
import { getAdminSupabaseClient } from "@/services/database/server";

export type AdminOverviewStat = {
  label: string;
  value: number;
  detail: string;
};

export type AdminOverviewData =
  | { status: "ready"; stats: readonly AdminOverviewStat[] }
  | { status: "unavailable" | "error" };

export async function getAdminOverviewData(): Promise<AdminOverviewData> {
  await requireAdmin("/admin");
  const database = await getAdminSupabaseClient();

  if (database.status !== "available") {
    return { status: database.status === "unavailable" ? "unavailable" : "error" };
  }

  const [achievements, certificates, projects, skills] = await Promise.all([
    database.client
      .from("achievements")
      .select("id", { count: "exact", head: true }),
    database.client
      .from("certificates")
      .select("id", { count: "exact", head: true }),
    database.client
      .from("projects")
      .select("id", { count: "exact", head: true }),
    database.client
      .from("skills")
      .select("id", { count: "exact", head: true }),
  ]);

  if (
    achievements.error ||
    achievements.count === null ||
    certificates.error ||
    certificates.count === null ||
    projects.error ||
    projects.count === null ||
    skills.error ||
    skills.count === null
  ) {
    return { status: "error" };
  }

  return {
    status: "ready",
    stats: [
      {
        label: "Achievements",
        value: achievements.count,
        detail: "Recorded milestones in your archive.",
      },
      {
        label: "Certificates",
        value: certificates.count,
        detail: "Credentials recorded in your archive.",
      },
      {
        label: "Projects",
        value: projects.count,
        detail: "Build log entries in your archive.",
      },
      {
        label: "Skills",
        value: skills.count,
        detail: "Capabilities listed in your archive.",
      },
    ],
  };
}
