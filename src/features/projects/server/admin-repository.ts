import "server-only";
import { requireAdmin } from "@/features/auth/server/access";
import { getAdminSupabaseClient } from "@/services/database/server";
import { STORAGE_BUCKET } from "@/services/storage/server";
import type {
  ProjectCategoryKey,
  ProjectPublicationState,
  ProjectStatusKey,
  ProjectVisibility,
} from "@/features/projects/types";

export type ProjectAdminImage = {
  mediaId: string;
  url: string;
  altText: string;
  filename: string;
  purpose: string;
};

export type ProjectAdminRecord = {
  id: string;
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
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  categories: readonly ProjectCategoryKey[];
  technologies: readonly string[];
  challenge: string | null;
  approach: string | null;
  outcome: string | null;
  lessonsLearned: string | null;
  images: readonly ProjectAdminImage[];
};

export type ProjectsAdminData =
  | { status: "ready"; records: readonly ProjectAdminRecord[] }
  | { status: "forbidden" | "unavailable" | "migration_missing" | "error" };

function isMissingMigration(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const code = Reflect.get(error, "code");
  return code === "PGRST205" || code === "42P01";
}

export async function getProjectsAdminData(): Promise<ProjectsAdminData> {
  const session = await requireAdmin("/admin/projects");
  if (session.role !== "owner" && session.role !== "admin") {
    return { status: "forbidden" };
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return { status: database.status === "unavailable" ? "unavailable" : "error" };
  }

  const [projectsRes, categoriesRes, technologiesRes, caseStudiesRes, mediaRes] =
    await Promise.all([
      database.client
        .from("projects")
        .select(
          "id,slug,title,summary,overview,status,year,source_url,demo_url,visibility,publication_state,featured,sort_order,published_at,created_at,updated_at",
        )
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false }),
      database.client
        .from("project_categories")
        .select("project_id,category,sort_order")
        .order("sort_order", { ascending: true }),
      database.client
        .from("project_technologies")
        .select("project_id,label,sort_order")
        .order("sort_order", { ascending: true }),
      database.client
        .from("project_case_studies")
        .select("project_id,challenge,approach,outcome,lessons_learned"),
      database.client
        .from("project_media")
        .select(
          "project_id,media_id,purpose,sort_order,media:media_id(id,storage_bucket,storage_path,alt_text,original_filename,media_type,state)",
        )
        .order("sort_order", { ascending: true }),
    ]);

  const firstError =
    projectsRes.error ??
    categoriesRes.error ??
    technologiesRes.error ??
    caseStudiesRes.error ??
    mediaRes.error;
  if (firstError) {
    return {
      status: isMissingMigration(firstError) ? "migration_missing" : "error",
    };
  }

  const categoriesByProject = new Map<string, ProjectCategoryKey[]>();
  for (const row of (categoriesRes.data ?? []) as Record<string, unknown>[]) {
    if (typeof row.project_id !== "string" || typeof row.category !== "string") {
      continue;
    }
    if (
      row.category !== "web" &&
      row.category !== "learning" &&
      row.category !== "other"
    ) {
      continue;
    }
    const list = categoriesByProject.get(row.project_id) ?? [];
    list.push(row.category);
    categoriesByProject.set(row.project_id, list);
  }

  const technologiesByProject = new Map<string, string[]>();
  for (const row of (technologiesRes.data ?? []) as Record<string, unknown>[]) {
    if (typeof row.project_id !== "string" || typeof row.label !== "string") {
      continue;
    }
    const list = technologiesByProject.get(row.project_id) ?? [];
    list.push(row.label);
    technologiesByProject.set(row.project_id, list);
  }

  const caseStudyByProject = new Map<string, Record<string, unknown>>();
  for (const row of (caseStudiesRes.data ?? []) as Record<string, unknown>[]) {
    if (typeof row.project_id === "string") {
      caseStudyByProject.set(row.project_id, row);
    }
  }

  const mediaByProject = new Map<string, Record<string, unknown>[]>();
  for (const row of (mediaRes.data ?? []) as Record<string, unknown>[]) {
    if (typeof row.project_id !== "string") continue;
    const list = mediaByProject.get(row.project_id) ?? [];
    list.push(row);
    mediaByProject.set(row.project_id, list);
  }

  const records = await Promise.all(
    ((projectsRes.data ?? []) as Record<string, unknown>[]).map(
      async (row): Promise<ProjectAdminRecord | null> => {
        if (
          typeof row.id !== "string" ||
          typeof row.slug !== "string" ||
          typeof row.title !== "string" ||
          typeof row.summary !== "string" ||
          typeof row.overview !== "string" ||
          typeof row.created_at !== "string" ||
          typeof row.updated_at !== "string"
        ) {
          return null;
        }

        const rawImages = await Promise.all(
          (mediaByProject.get(row.id) ?? []).map(async (relation) => {
            const media = relation.media as Record<string, unknown> | null;
            if (
              !media ||
              typeof relation.media_id !== "string" ||
              media.storage_bucket !== STORAGE_BUCKET ||
              media.media_type !== "image" ||
              media.state !== "ready" ||
              typeof media.storage_path !== "string"
            ) {
              return null;
            }
            const signed = await database.client.storage
              .from(STORAGE_BUCKET)
              .createSignedUrl(media.storage_path, 900);
            if (signed.error || !signed.data?.signedUrl) return null;
            return {
              mediaId: relation.media_id,
              url: signed.data.signedUrl,
              altText: typeof media.alt_text === "string" ? media.alt_text : "",
              filename:
                typeof media.original_filename === "string"
                  ? media.original_filename
                  : "Project image",
              purpose:
                typeof relation.purpose === "string" ? relation.purpose : "cover",
            };
          }),
        );

        const caseStudy = caseStudyByProject.get(row.id);

        return {
          id: row.id,
          slug: row.slug,
          title: row.title,
          summary: row.summary,
          overview: row.overview,
          status:
            row.status === "complete" || row.status === "on_hold"
              ? row.status
              : "in_progress",
          year: typeof row.year === "number" ? row.year : null,
          sourceUrl: typeof row.source_url === "string" ? row.source_url : null,
          demoUrl: typeof row.demo_url === "string" ? row.demo_url : null,
          visibility:
            row.visibility === "public" || row.visibility === "unlisted"
              ? row.visibility
              : "private",
          publicationState:
            row.publication_state === "published" ||
            row.publication_state === "archived"
              ? row.publication_state
              : "draft",
          featured: row.featured === true,
          sortOrder: typeof row.sort_order === "number" ? row.sort_order : 0,
          publishedAt:
            typeof row.published_at === "string" ? row.published_at : null,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
          categories: categoriesByProject.get(row.id) ?? [],
          technologies: technologiesByProject.get(row.id) ?? [],
          challenge:
            caseStudy && typeof caseStudy.challenge === "string"
              ? caseStudy.challenge
              : null,
          approach:
            caseStudy && typeof caseStudy.approach === "string"
              ? caseStudy.approach
              : null,
          outcome:
            caseStudy && typeof caseStudy.outcome === "string"
              ? caseStudy.outcome
              : null,
          lessonsLearned:
            caseStudy && typeof caseStudy.lessons_learned === "string"
              ? caseStudy.lessons_learned
              : null,
          images: rawImages.filter(
            (img): img is ProjectAdminImage => img !== null,
          ),
        };
      },
    ),
  );

  const validRecords = records.filter(
    (record): record is ProjectAdminRecord => record !== null,
  );
  if (validRecords.length !== (projectsRes.data ?? []).length) {
    return { status: "error" };
  }

  return { status: "ready", records: validRecords };
}
