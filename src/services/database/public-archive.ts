import "server-only";
import { getPublicSupabaseClient } from "@/services/database/server";
import type { DatabaseClientResult } from "@/services/database/server";

export type PublicArchiveTable =
  | "profiles"
  | "achievements"
  | "certificates"
  | "projects"
  | "skills"
  | "missions"
  | "learning_entries"
  | "knowledge_notes"
  | "timeline_events";

export type PublicArchiveQueryResult =
  | { status: "ready"; rows: readonly Record<string, unknown>[] }
  | Exclude<DatabaseClientResult, { status: "available" }>
  | { status: "error"; reason: "query_failed" };

const publicColumns: Record<PublicArchiveTable, string> = {
  profiles:
    "id,slug,display_name,biography,visibility,publication_state,sort_order,created_at,updated_at",
  achievements:
    "id,slug,title,short_description,full_description,category,occurred_on,importance,rarity,verification,visibility,publication_state,featured,sort_order,published_at,created_at,updated_at",
  certificates:
    "id,slug,title,issuer,description,issued_on,verification,visibility,publication_state,featured,sort_order,published_at,created_at,updated_at",
  projects:
    "id,slug,title,summary,overview,status,year,source_url,demo_url,visibility,publication_state,featured,sort_order,published_at,created_at,updated_at",
  skills:
    "id,slug,title,short_description,full_description,category,level,importance,verification,visibility,publication_state,featured,sort_order,published_at,created_at,updated_at",
  missions:
    "id,slug,title,description,status,visibility,publication_state,sort_order,published_at,created_at,updated_at",
  learning_entries:
    "id,slug,title,body,entry_date,sort_order,visibility,publication_state,created_at,updated_at",
  knowledge_notes:
    "id,parent_id,slug,title,description,icon,body,visibility,publication_state,sort_order,published_at,created_at,updated_at",
  timeline_events:
    "id,title,summary,occurred_at,achievement_id,certificate_id,project_id,mission_id,learning_entry_id,visibility,publication_state,sort_order,created_at,updated_at",
};

const verifiedTables = new Set<PublicArchiveTable>([
  "achievements",
  "certificates",
  "skills",
]);

export async function listPublicArchiveRecords(
  table: PublicArchiveTable,
): Promise<PublicArchiveQueryResult> {
  const database = getPublicSupabaseClient();
  if (database.status !== "available") {
    return database;
  }

  let query = database.client
    .from(table)
    .select(publicColumns[table])
    .eq("visibility", "public")
    .eq("publication_state", "published");

  if (verifiedTables.has(table)) {
    query = query.eq("verification", "verified");
  }

  const { data, error } = await query
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });

  if (error) {
    return { status: "error", reason: "query_failed" };
  }

  return {
    status: "ready",
    rows: (data ?? []) as unknown as readonly Record<string, unknown>[],
  };
}

export async function listPublicAchievementRelations(achievementIds: readonly string[]) {
  const database = getPublicSupabaseClient();
  if (database.status !== "available" || achievementIds.length === 0) {
    return { status: database.status === "available" ? "ready" as const : "unavailable" as const, projects: [], certificates: [] };
  }

  const [projects, certificates] = await Promise.all([
    database.client
      .from("achievement_projects")
      .select("achievement_id,project_id,projects(id,slug,title)")
      .in("achievement_id", [...achievementIds]),
    database.client
      .from("certificate_achievements")
      .select("achievement_id,certificate_id,certificates(id,slug,title)")
      .in("achievement_id", [...achievementIds]),
  ]);

  if (projects.error || certificates.error) {
    return { status: "error" as const, projects: [], certificates: [] };
  }

  return {
    status: "ready" as const,
    projects: projects.data ?? [],
    certificates: certificates.data ?? [],
  };
}

export async function listPublicCertificateRelations(certificateIds: readonly string[]) {
  const database = getPublicSupabaseClient();
  if (database.status !== "available" || certificateIds.length === 0) {
    return {
      status: database.status === "available" ? ("ready" as const) : ("unavailable" as const),
      achievements: [],
      skills: [],
      projects: [],
    };
  }

  const [achievements, skills, projects] = await Promise.all([
    database.client
      .from("certificate_achievements")
      .select("certificate_id,achievement_id,achievements(id,slug,title)")
      .in("certificate_id", [...certificateIds]),
    database.client
      .from("certificate_skills")
      .select("certificate_id,skill_id,skills(id,slug,title)")
      .in("certificate_id", [...certificateIds]),
    database.client
      .from("certificate_projects")
      .select("certificate_id,project_id,projects(id,slug,title)")
      .in("certificate_id", [...certificateIds]),
  ]);

  if (achievements.error || skills.error || projects.error) {
    return {
      status: "error" as const,
      achievements: [],
      skills: [],
      projects: [],
    };
  }

  return {
    status: "ready" as const,
    achievements: achievements.data ?? [],
    skills: skills.data ?? [],
    projects: projects.data ?? [],
  };
}

export type PublicCertificateMediaRow = {
  media_id: string;
  storage_path: string;
  original_filename: string;
  mime_type: "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
  alt_text: string | null;
};

/** The RPC itself enforces certificate and media public eligibility. */
export async function getPublicCertificatePrimaryMedia(certificateId: string) {
  const database = getPublicSupabaseClient();
  if (database.status !== "available") return database;
  const { data, error } = await database.client.rpc("get_public_certificate_primary_media", {
    requested_certificate_id: certificateId,
  });
  if (error) return { status: "error" as const, reason: "query_failed" as const };
  return { status: "ready" as const, row: (data?.[0] ?? null) as PublicCertificateMediaRow | null, client: database.client };
}

export async function getPublicCertificateEvidence(certificateId: string) {
  const database = getPublicSupabaseClient();
  if (database.status !== "available") return database;
  const { data, error } = await database.client.rpc("get_public_certificate_evidence", { requested_certificate_id: certificateId });
  if (error) return { status: "error" as const, reason: "query_failed" as const };
  return { status: "ready" as const, rows: (data ?? []) as PublicCertificateMediaRow[], client: database.client };
}
