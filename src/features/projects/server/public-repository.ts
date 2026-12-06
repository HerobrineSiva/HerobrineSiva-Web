import "server-only";
import { getPublicSupabaseClient } from "@/services/database/server";
import { STORAGE_BUCKET } from "@/services/storage/server";
import {
  isValidProjectSlug,
  mapProjectCategoryLabel,
  mapProjectStatusLabel,
} from "@/features/projects/server/validation";
import type {
  Project,
  ProjectCaseStudy,
  ProjectCategory,
  ProjectImage,
} from "@/features/projects/types";

const DEFAULT_PROJECT_IMAGE = "/Firefly_RemoveBackground.png";

export type PublicProjectsResult =
  | { status: "ready"; projects: readonly Project[] }
  | { status: "unavailable" | "migration_missing" | "error" };

export type PublicProjectDetailResult =
  | { status: "ready"; project: Project }
  | { status: "not_found" | "unavailable" | "migration_missing" | "error" };

function isMissingMigration(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const code = Reflect.get(error, "code");
  return code === "PGRST205" || code === "42P01";
}

async function resolvePublicImages(
  client: Extract<
    ReturnType<typeof getPublicSupabaseClient>,
    { status: "available" }
  >["client"],
  relations: readonly Record<string, unknown>[],
): Promise<ProjectImage[]> {
  const images: ProjectImage[] = [];
  for (const relation of relations) {
    const media = relation.media as Record<string, unknown> | null;
    if (
      !media ||
      media.storage_bucket !== STORAGE_BUCKET ||
      media.media_type !== "image" ||
      media.state !== "ready" ||
      media.visibility !== "public" ||
      typeof media.storage_path !== "string"
    ) {
      continue;
    }

    const signed = await client.storage
      .from(STORAGE_BUCKET)
      .createSignedUrl(media.storage_path, 300);
    if (signed.error || !signed.data?.signedUrl) {
      continue;
    }

    images.push({
      url: signed.data.signedUrl,
      altText: typeof media.alt_text === "string" ? media.alt_text : "",
      purpose: typeof relation.purpose === "string" ? relation.purpose : "cover",
    });
  }
  return images;
}

export async function getPublicProjects(): Promise<PublicProjectsResult> {
  const database = getPublicSupabaseClient();
  if (database.status !== "available") {
    return { status: "unavailable" };
  }

  const projectsRes = await database.client
    .from("projects")
    .select(
      "id,slug,title,summary,overview,status,year,source_url,demo_url,featured,sort_order,created_at",
    )
    .eq("visibility", "public")
    .eq("publication_state", "published")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });

  if (projectsRes.error) {
    return {
      status: isMissingMigration(projectsRes.error)
        ? "migration_missing"
        : "error",
    };
  }

  const projectRows = (projectsRes.data ?? []) as Record<string, unknown>[];
  const projectIds = projectRows
    .map((row) => row.id)
    .filter((id): id is string => typeof id === "string");

  if (projectIds.length === 0) {
    return { status: "ready", projects: [] };
  }

  const [categoriesRes, technologiesRes, mediaRes] = await Promise.all([
    database.client
      .from("project_categories")
      .select("project_id,category,sort_order")
      .in("project_id", projectIds)
      .order("sort_order", { ascending: true }),
    database.client
      .from("project_technologies")
      .select("project_id,label,sort_order")
      .in("project_id", projectIds)
      .order("sort_order", { ascending: true }),
    database.client
      .from("project_media")
      .select(
        "project_id,media_id,purpose,sort_order,media:media!project_media_media_id_fkey(id,storage_bucket,storage_path,alt_text,media_type,state,visibility)",
      )
      .in("project_id", projectIds)
      .order("sort_order", { ascending: true }),
  ]);

  if (categoriesRes.error || technologiesRes.error || mediaRes.error) {
    return { status: "error" };
  }

  const categoriesByProject = new Map<string, ProjectCategory[]>();
  for (const row of (categoriesRes.data ?? []) as Record<string, unknown>[]) {
    if (typeof row.project_id !== "string") continue;
    const label = mapProjectCategoryLabel(row.category);
    if (!label) continue;
    const list = categoriesByProject.get(row.project_id) ?? [];
    list.push(label);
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

  const mediaByProject = new Map<string, Record<string, unknown>[]>();
  for (const row of (mediaRes.data ?? []) as Record<string, unknown>[]) {
    if (typeof row.project_id !== "string") continue;
    const list = mediaByProject.get(row.project_id) ?? [];
    list.push(row);
    mediaByProject.set(row.project_id, list);
  }

  const projects: Project[] = [];
  for (const row of projectRows) {
    if (
      typeof row.id !== "string" ||
      typeof row.slug !== "string" ||
      typeof row.title !== "string" ||
      typeof row.summary !== "string" ||
      typeof row.overview !== "string"
    ) {
      return { status: "error" };
    }

    const images = await resolvePublicImages(
      database.client,
      mediaByProject.get(row.id) ?? [],
    );
    const coverImage = images[0];

    projects.push({
      id: row.id,
      slug: row.slug,
      title: row.title,
      summary: row.summary,
      overview: row.overview,
      technologies: technologiesByProject.get(row.id) ?? [],
      categories: categoriesByProject.get(row.id) ?? [],
      status: mapProjectStatusLabel(row.status),
      year: typeof row.year === "number" ? row.year : null,
      featured: row.featured === true,
      imageSrc: coverImage?.url ?? DEFAULT_PROJECT_IMAGE,
      imageAlt: coverImage?.altText || `${row.title} preview`,
      images,
      sourceUrl: typeof row.source_url === "string" ? row.source_url : undefined,
      demoUrl: typeof row.demo_url === "string" ? row.demo_url : undefined,
    });
  }

  return { status: "ready", projects };
}

export async function getPublicProjectBySlug(
  slug: string,
): Promise<PublicProjectDetailResult> {
  if (!isValidProjectSlug(slug)) {
    return { status: "not_found" };
  }

  const database = getPublicSupabaseClient();
  if (database.status !== "available") {
    return { status: "unavailable" };
  }

  const projectRes = await database.client
    .from("projects")
    .select(
      "id,slug,title,summary,overview,status,year,source_url,demo_url,featured",
    )
    .eq("slug", slug)
    .eq("visibility", "public")
    .eq("publication_state", "published")
    .maybeSingle();

  if (projectRes.error) {
    return {
      status: isMissingMigration(projectRes.error)
        ? "migration_missing"
        : "error",
    };
  }

  const row = projectRes.data as Record<string, unknown> | null;
  if (!row || typeof row.id !== "string") {
    return { status: "not_found" };
  }

  const [categoriesRes, technologiesRes, caseStudyRes, mediaRes] =
    await Promise.all([
      database.client
        .from("project_categories")
        .select("category,sort_order")
        .eq("project_id", row.id)
        .order("sort_order", { ascending: true }),
      database.client
        .from("project_technologies")
        .select("label,sort_order")
        .eq("project_id", row.id)
        .order("sort_order", { ascending: true }),
      database.client
        .from("project_case_studies")
        .select("challenge,approach,outcome,lessons_learned")
        .eq("project_id", row.id)
        .maybeSingle(),
      database.client
        .from("project_media")
        .select(
          "media_id,purpose,sort_order,media:media!project_media_media_id_fkey(id,storage_bucket,storage_path,alt_text,media_type,state,visibility)",
        )
        .eq("project_id", row.id)
        .order("sort_order", { ascending: true }),
    ]);

  if (
    categoriesRes.error ||
    technologiesRes.error ||
    caseStudyRes.error ||
    mediaRes.error
  ) {
    return { status: "error" };
  }

  const categories = ((categoriesRes.data ?? []) as Record<string, unknown>[])
    .map((item) => mapProjectCategoryLabel(item.category))
    .filter((item): item is ProjectCategory => item !== null);

  const technologies = (
    (technologiesRes.data ?? []) as Record<string, unknown>[]
  )
    .map((item) => item.label)
    .filter((label): label is string => typeof label === "string");

  const images = await resolvePublicImages(
    database.client,
    (mediaRes.data ?? []) as Record<string, unknown>[],
  );
  const coverImage = images[0];

  const rawCaseStudy = caseStudyRes.data as Record<string, unknown> | null;
  const caseStudy: ProjectCaseStudy | null = rawCaseStudy
    ? {
        challenge:
          typeof rawCaseStudy.challenge === "string"
            ? rawCaseStudy.challenge
            : null,
        approach:
          typeof rawCaseStudy.approach === "string"
            ? rawCaseStudy.approach
            : null,
        outcome:
          typeof rawCaseStudy.outcome === "string"
            ? rawCaseStudy.outcome
            : null,
        lessonsLearned:
          typeof rawCaseStudy.lessons_learned === "string"
            ? rawCaseStudy.lessons_learned
            : null,
      }
    : null;

  return {
    status: "ready",
    project: {
      id: row.id,
      slug: typeof row.slug === "string" ? row.slug : slug,
      title: typeof row.title === "string" ? row.title : "Untitled project",
      summary: typeof row.summary === "string" ? row.summary : "",
      overview: typeof row.overview === "string" ? row.overview : "",
      technologies,
      categories,
      status: mapProjectStatusLabel(row.status),
      year: typeof row.year === "number" ? row.year : null,
      featured: row.featured === true,
      imageSrc: coverImage?.url ?? DEFAULT_PROJECT_IMAGE,
      imageAlt:
        coverImage?.altText ||
        `${typeof row.title === "string" ? row.title : "Project"} preview`,
      images,
      caseStudy,
      sourceUrl: typeof row.source_url === "string" ? row.source_url : undefined,
      demoUrl: typeof row.demo_url === "string" ? row.demo_url : undefined,
    },
  };
}
