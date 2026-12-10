"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/features/auth/server/access";
import {
  isProjectUuid,
  projectPublicationValues,
  validateProjectInput,
} from "@/features/projects/server/validation";
import type { ProjectPublicationState } from "@/features/projects/types";
import { getAdminSupabaseClient } from "@/services/database/server";
import {
  deleteMediaFile,
  MAX_FILE_SIZE,
  uploadMedia,
} from "@/services/storage/server";

export type ProjectActionResult =
  | { status: "success"; message: string; projectId?: string }
  | {
      status: "invalid" | "forbidden" | "unavailable" | "error";
      message: string;
      fieldErrors?: Record<string, string>;
    };

const imageMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const maxProjectImages = 6;
const maxTotalPhotoSize = 20 * 1024 * 1024;

async function requireProjectAdmin() {
  const session = await requireAdmin("/admin/projects");
  return session.role === "owner" || session.role === "admin" ? session : null;
}

function revalidateProjectRoutes(slug?: string) {
  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath("/projects");
  if (slug) {
    revalidatePath(`/projects/${slug}`);
  }
  revalidatePath("/admin/projects");
}

function readOptionalText(formData: FormData, key: string): string | null {
  const value = formData.get(key);
  return typeof value === "string" ? value : null;
}

export async function saveProjectAction(
  _previousState: ProjectActionResult | null,
  formData: FormData,
): Promise<ProjectActionResult> {
  const admin = await requireProjectAdmin();
  if (!admin) {
    return {
      status: "forbidden",
      message: "Only administrators can manage projects.",
    };
  }

  const rawPhotos = formData.getAll("photos");
  const photos: File[] = [];
  for (const entry of rawPhotos) {
    if (!(entry instanceof File)) {
      return {
        status: "invalid",
        message: "Choose valid image files.",
        fieldErrors: { photos: "Choose valid image files." },
      };
    }
    if (entry.size === 0 && !entry.name) continue;
    photos.push(entry);
  }

  const validation = validateProjectInput({
    id: readOptionalText(formData, "id") ?? undefined,
    title: readOptionalText(formData, "title"),
    slug: readOptionalText(formData, "slug"),
    summary: readOptionalText(formData, "summary"),
    overview: readOptionalText(formData, "overview"),
    status: readOptionalText(formData, "status"),
    year: readOptionalText(formData, "year"),
    sourceUrl: readOptionalText(formData, "sourceUrl"),
    demoUrl: readOptionalText(formData, "demoUrl"),
    visibility: readOptionalText(formData, "visibility"),
    publicationState: readOptionalText(formData, "publicationState"),
    featured: formData.get("featured") === "on",
    sortOrder: readOptionalText(formData, "sortOrder"),
    categories: formData.getAll("categories"),
    technologies: readOptionalText(formData, "technologies"),
    challenge: readOptionalText(formData, "challenge"),
    approach: readOptionalText(formData, "approach"),
    outcome: readOptionalText(formData, "outcome"),
    lessonsLearned: readOptionalText(formData, "lessonsLearned"),
    mediaIds: formData.getAll("mediaIds"),
  });

  if (!validation.success) {
    return {
      status: "invalid",
      message: validation.message,
      fieldErrors: validation.fieldErrors,
    };
  }

  if (
    photos.length > maxProjectImages ||
    validation.values.mediaIds.length + photos.length > maxProjectImages
  ) {
    return {
      status: "invalid",
      message: "A project can include up to six images.",
      fieldErrors: {
        photos: "Remove images so the project includes no more than six.",
      },
    };
  }

  if (photos.some((photo) => photo.size <= 0)) {
    return {
      status: "invalid",
      message: "Uploaded images cannot be empty.",
      fieldErrors: { photos: "Choose non-empty JPEG, PNG, or WebP files." },
    };
  }

  if (
    photos.some(
      (photo) =>
        photo.size > MAX_FILE_SIZE ||
        !photo.type ||
        !imageMimeTypes.has(photo.type),
    ) ||
    photos.reduce((total, photo) => total + photo.size, 0) > maxTotalPhotoSize
  ) {
    return {
      status: "invalid",
      message: "Images must be JPEG, PNG, or WebP, 10 MiB each, and 20 MiB total.",
      fieldErrors: { photos: "Check image formats and upload size limits." },
    };
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return {
      status: database.status,
      message: "The authenticated Projects database is unavailable. No changes were saved.",
    };
  }

  const uploadedMediaIds: string[] = [];
  const targetMediaVisibility =
    validation.values.publicationState === "published" &&
    validation.values.visibility === "public"
      ? "public"
      : "private";

  for (const photo of photos) {
    const upload = await uploadMedia({
      fileBuffer: Buffer.from(await photo.arrayBuffer()),
      originalFilename: photo.name,
      declaredMimeType: photo.type,
      folder: "projects",
      visibility: targetMediaVisibility,
      state: "ready",
      altText: validation.values.title,
    });
    if (!upload.success) {
      await Promise.all(uploadedMediaIds.map((id) => deleteMediaFile(id)));
      return {
        status: "invalid",
        message: upload.error,
        fieldErrors: { photos: upload.error },
      };
    }
    uploadedMediaIds.push(upload.media.id);
  }

  const mediaIds = [...validation.values.mediaIds, ...uploadedMediaIds];
  const { data, error } = await database.client.rpc(
    "save_project_with_relations",
    {
      p_id: validation.values.id ?? null,
      p_slug: validation.values.slug,
      p_title: validation.values.title,
      p_summary: validation.values.summary,
      p_overview: validation.values.overview,
      p_status: validation.values.status,
      p_year: validation.values.year,
      p_source_url: validation.values.sourceUrl,
      p_demo_url: validation.values.demoUrl,
      p_visibility: validation.values.visibility,
      p_publication_state: validation.values.publicationState,
      p_featured: validation.values.featured,
      p_sort_order: validation.values.sortOrder,
      p_categories: [...validation.values.categories],
      p_technologies: [...validation.values.technologies],
      p_challenge: validation.values.challenge,
      p_approach: validation.values.approach,
      p_outcome: validation.values.outcome,
      p_lessons_learned: validation.values.lessonsLearned,
      p_media_ids: mediaIds,
    },
  );

  if (error || typeof data !== "string" || !isProjectUuid(data)) {
    await Promise.all(uploadedMediaIds.map((id) => deleteMediaFile(id)));
    const code =
      typeof error === "object" && error !== null
        ? Reflect.get(error, "code")
        : null;
    if (code === "23505") {
      return {
        status: "invalid",
        message: "A project with that slug already exists.",
        fieldErrors: { slug: "Choose a unique project slug." },
      };
    }
    return {
      status: "error",
      message: "The project could not be saved. Verify database migrations are applied.",
    };
  }

  revalidateProjectRoutes(validation.values.slug);
  return {
    status: "success",
    projectId: data,
    message:
      validation.values.publicationState === "published"
        ? "Project saved and published."
        : validation.values.publicationState === "archived"
          ? "Project saved as archived."
          : "Project saved as draft.",
  };
}

export async function setProjectPublicationAction(
  projectId: string,
  publicationState: unknown,
): Promise<ProjectActionResult> {
  const admin = await requireProjectAdmin();
  if (!admin) {
    return {
      status: "forbidden",
      message: "Only administrators can change project publication status.",
    };
  }

  if (
    !isProjectUuid(projectId) ||
    !projectPublicationValues.includes(
      publicationState as ProjectPublicationState,
    )
  ) {
    return { status: "invalid", message: "Choose a valid project status transition." };
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return {
      status: database.status,
      message: "The authenticated Projects database is unavailable.",
    };
  }

  const { error } = await database.client.rpc("set_project_publication_state", {
    p_project_id: projectId,
    p_publication_state: publicationState as ProjectPublicationState,
  });

  if (error) {
    return {
      status: "error",
      message: "The project publication status could not be updated.",
    };
  }

  revalidateProjectRoutes();
  return {
    status: "success",
    projectId,
    message:
      publicationState === "published"
        ? "Project published."
        : publicationState === "archived"
          ? "Project archived and hidden from public view."
          : "Project moved to draft.",
  };
}

export async function deleteProjectAction(
  projectId: string,
  confirmation: string,
): Promise<ProjectActionResult> {
  const admin = await requireProjectAdmin();
  if (!admin) {
    return {
      status: "forbidden",
      message: "Only administrators can delete projects.",
    };
  }

  if (!isProjectUuid(projectId) || confirmation !== "DELETE") {
    return {
      status: "invalid",
      message: "Confirm deletion before removing a project.",
    };
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return {
      status: database.status,
      message: "The authenticated Projects database is unavailable.",
    };
  }

  const { data, error } = await database.client
    .from("projects")
    .delete()
    .eq("id", projectId)
    .select("id,slug")
    .maybeSingle();

  if (error || !data) {
    return {
      status: "error",
      message: "The project could not be deleted.",
    };
  }

  revalidateProjectRoutes(typeof data.slug === "string" ? data.slug : undefined);
  return {
    status: "success",
    message: "Project deleted.",
  };
}
