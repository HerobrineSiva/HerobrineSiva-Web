"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/features/auth/server/access";
import { getAdminSupabaseClient } from "@/services/database/server";
import { validateAchievementForm } from "@/features/achievements/server/validation";

export type AchievementActionState = {
  status: "idle" | "invalid" | "unavailable" | "error" | "success";
  fieldErrors?: Record<string, string>;
  message?: string;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function logAchievementInsertError(error: {
  code: string;
  message: string;
  details: string;
  hint: string;
}) {
  const constraint = [error.message, error.details, error.hint]
    .join(" ")
    .match(/\bconstraint\s+["']?([^"'\s,]+)/i)?.[1] ?? null;

  console.error("[achievements] Failed to insert achievement", {
    code: error.code,
    message: error.message,
    details: error.details,
    hint: error.hint,
    constraint,
  });
}

async function getAuthorizedClient() {
  await requireAdmin("/admin/achievements");
  return getAdminSupabaseClient();
}

async function validateRelationships(
  database: NonNullable<Extract<Awaited<ReturnType<typeof getAdminSupabaseClient>>, { status: "available" }>>["client"],
  values: { project_ids: string[]; certificate_ids: string[]; skill_ids: string[]; mission_ids: string[]; resume_version_ids: string[]; tag_ids: string[]; media_ids: string[] },
) {
  const checks = [
    ["projects", values.project_ids],
    ["certificates", values.certificate_ids],
    ["skills", values.skill_ids],
    ["missions", values.mission_ids],
    ["resume_versions", values.resume_version_ids],
    ["tags", values.tag_ids],
    ["media", values.media_ids],
  ] as const;

  for (const [table, ids] of checks) {
    if (ids.length === 0) continue;
    const query = database.from(table).select("id").in("id", ids);
    const result = table === "media"
      ? await database.from("media").select("id").eq("state", "ready").in("id", ids)
      : await query;

    if (result.error || result.data?.length !== ids.length) {
      return false;
    }
  }

  return true;
}

async function synchronizeRelationships(
  database: Extract<Awaited<ReturnType<typeof getAdminSupabaseClient>>, { status: "available" }> ["client"],
  achievementId: string,
  values: { project_ids: string[]; certificate_ids: string[]; skill_ids: string[]; mission_ids: string[]; resume_version_ids: string[]; tag_ids: string[]; media_ids: string[] },
) {
  const [existingProjects, existingCertificates, existingSkills, existingMissions, existingResumes, existingTags, existingMedia] = await Promise.all([
    database.from("achievement_projects").select("project_id").eq("achievement_id", achievementId),
    database.from("certificate_achievements").select("certificate_id").eq("achievement_id", achievementId),
    database.from("achievement_skills").select("skill_id").eq("achievement_id", achievementId),
    database.from("achievement_missions").select("mission_id").eq("achievement_id", achievementId),
    database.from("achievement_resume_versions").select("resume_version_id").eq("achievement_id", achievementId),
    database.from("achievement_tags").select("tag_id").eq("achievement_id", achievementId),
    database.from("achievement_media").select("media_id").eq("achievement_id", achievementId),
  ]);

  if (existingProjects.error || existingCertificates.error || existingSkills.error || existingMissions.error || existingResumes.error || existingTags.error || existingMedia.error) {
    return false;
  }

  const projectIds = (existingProjects.data ?? []).map((row) => row.project_id);
  const certificateIds = (existingCertificates.data ?? []).map((row) => row.certificate_id);
  const skillIds = (existingSkills.data ?? []).map((row) => row.skill_id);
  const missionIds = (existingMissions.data ?? []).map((row) => row.mission_id);
  const resumeVersionIds = (existingResumes.data ?? []).map((row) => row.resume_version_id);
  const tagIds = (existingTags.data ?? []).map((row) => row.tag_id);
  const mediaIds = (existingMedia.data ?? []).map((row) => row.media_id);

  const [projectInsert, certificateInsert, skillInsert, missionInsert, resumeInsert, tagInsert, mediaInsert] = await Promise.all([
    database.from("achievement_projects").insert(values.project_ids.filter((id) => !projectIds.includes(id)).map((project_id) => ({ achievement_id: achievementId, project_id }))),
    database.from("certificate_achievements").insert(values.certificate_ids.filter((id) => !certificateIds.includes(id)).map((certificate_id) => ({ achievement_id: achievementId, certificate_id }))),
    database.from("achievement_skills").insert(values.skill_ids.filter((id) => !skillIds.includes(id)).map((skill_id) => ({ achievement_id: achievementId, skill_id }))),
    database.from("achievement_missions").insert(values.mission_ids.filter((id) => !missionIds.includes(id)).map((mission_id) => ({ achievement_id: achievementId, mission_id }))),
    database.from("achievement_resume_versions").insert(values.resume_version_ids.filter((id) => !resumeVersionIds.includes(id)).map((resume_version_id) => ({ achievement_id: achievementId, resume_version_id }))),
    database.from("achievement_tags").insert(values.tag_ids.filter((id) => !tagIds.includes(id)).map((tag_id) => ({ achievement_id: achievementId, tag_id }))),
    database.from("achievement_media").insert(values.media_ids.filter((id) => !mediaIds.includes(id)).map((media_id) => ({ achievement_id: achievementId, media_id, purpose: "evidence" }))),
  ]);

  if (projectInsert.error || certificateInsert.error || skillInsert.error || missionInsert.error || resumeInsert.error || tagInsert.error || mediaInsert.error) {
    return false;
  }

  const removals = [
    ...projectIds.filter((id) => !values.project_ids.includes(id)).map((id) => database.from("achievement_projects").delete().eq("achievement_id", achievementId).eq("project_id", id)),
    ...certificateIds.filter((id) => !values.certificate_ids.includes(id)).map((id) => database.from("certificate_achievements").delete().eq("achievement_id", achievementId).eq("certificate_id", id)),
    ...skillIds.filter((id) => !values.skill_ids.includes(id)).map((id) => database.from("achievement_skills").delete().eq("achievement_id", achievementId).eq("skill_id", id)),
    ...missionIds.filter((id) => !values.mission_ids.includes(id)).map((id) => database.from("achievement_missions").delete().eq("achievement_id", achievementId).eq("mission_id", id)),
    ...resumeVersionIds.filter((id) => !values.resume_version_ids.includes(id)).map((id) => database.from("achievement_resume_versions").delete().eq("achievement_id", achievementId).eq("resume_version_id", id)),
    ...tagIds.filter((id) => !values.tag_ids.includes(id)).map((id) => database.from("achievement_tags").delete().eq("achievement_id", achievementId).eq("tag_id", id)),
    ...mediaIds.filter((id) => !values.media_ids.includes(id)).map((id) => database.from("achievement_media").delete().eq("achievement_id", achievementId).eq("media_id", id)),
  ];
  const removalResults = await Promise.all(removals);

  return removalResults.every((result) => !result.error);
}

function invalidateAchievementPages(slug?: string) {
  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/achievements");
  revalidatePath("/admin/achievements");
  if (slug) revalidatePath(`/achievements/${slug}`);
}

export async function saveAchievementAction(
  _previousState: AchievementActionState,
  formData: FormData,
): Promise<AchievementActionState> {
  const validation = validateAchievementForm(formData);
  if (!validation.success) {
    return { status: "invalid", fieldErrors: validation.fieldErrors, message: "Review the marked fields." };
  }

  const { values } = validation;
  const clientResult = await getAuthorizedClient();
  if (clientResult.status !== "available") {
    return {
      status: clientResult.status === "unavailable" ? "unavailable" : "error",
      message: "Achievement storage is unavailable. Check the Supabase and authenticated database configuration.",
    };
  }

  const relationshipsValid = await validateRelationships(clientResult.client, values);
  if (!relationshipsValid) {
    return {
      status: "invalid",
      fieldErrors: { id: "A selected related record is unavailable or invalid." },
      message: "Review the selected project, certificate, tag, and evidence records.",
    };
  }

  const payload = {
    slug: values.slug,
    title: values.title,
    short_description: values.short_description,
    full_description: values.full_description,
    category: values.category,
    occurred_on: values.occurred_on,
    importance: values.importance,
    rarity: values.rarity,
    verification: values.verification,
    visibility: values.visibility,
    publication_state: values.publication_state,
    featured: values.featured,
    published_at: values.publication_state === "published" ? new Date().toISOString() : null,
  };

  try {
    let achievementId = values.id;
    let previousSlug: string | undefined;

    if (achievementId) {
      if (!UUID_PATTERN.test(achievementId)) {
        return { status: "invalid", fieldErrors: { id: "The achievement identifier is invalid." } };
      }

      const existing = await clientResult.client.from("achievements").select("slug").eq("id", achievementId).maybeSingle();
      if (existing.error || !existing.data) {
        return { status: "error", message: "The achievement could not be found or updated." };
      }
      previousSlug = existing.data.slug;

      const update = await clientResult.client.from("achievements").update(payload).eq("id", achievementId);
      if (update.error) {
        return { status: "error", message: "The achievement could not be saved. Check for a duplicate slug or database validation error." };
      }
    } else {
      const insert = await clientResult.client.from("achievements").insert(payload).select("id").single();
      if (insert.error) {
        logAchievementInsertError(insert.error);
        if (insert.error.code === "23505") {
          return {
            status: "error",
            fieldErrors: { slug: "This slug is already in use. Choose a different slug." },
            message: "An achievement with this URL slug already exists. Choose a different slug.",
          };
        }
        return { status: "error", message: "The achievement could not be created. Please try again." };
      }
      if (!insert.data) {
        console.error("[achievements] Insert returned no row and no error");
        return { status: "error", message: "The achievement could not be created. Please try again." };
      }
      achievementId = insert.data.id;
    }

    if (!achievementId) {
      return { status: "error", message: "The achievement record was not assigned an identifier." };
    }

    const relationsSaved = await synchronizeRelationships(clientResult.client, achievementId, values);
    if (!relationsSaved) {
      invalidateAchievementPages(previousSlug);
      invalidateAchievementPages(values.slug);
      return {
        status: "error",
        message: "The achievement record was saved, but one or more relationships could not be synchronized. Review and retry the relationship selections.",
      };
    }

    invalidateAchievementPages(previousSlug);
    invalidateAchievementPages(values.slug);
    return { status: "success", message: "Achievement saved." };
  } catch (error) {
    console.error("[achievements] Achievement save request failed unexpectedly", error);
    return { status: "error", message: "The achievement request could not be completed." };
  }
}

export async function setAchievementStateAction(formData: FormData) {
  await requireAdmin("/admin/achievements");
  const id = String(formData.get("id") ?? "");
  const field = String(formData.get("field") ?? "");
  const enabled = formData.get("enabled") === "true";
  if (!UUID_PATTERN.test(id) || !["featured", "publication_state"].includes(field)) {
    redirect("/admin/achievements?notice=invalid");
  }

  const clientResult = await getAdminSupabaseClient();
  if (clientResult.status !== "available") {
    redirect("/admin/achievements?notice=unavailable");
  }

  const { data: record, error: readError } = await clientResult.client
    .from("achievements")
    .select("slug,verification,visibility,publication_state")
    .eq("id", id)
    .maybeSingle();
  if (readError || !record) redirect("/admin/achievements?notice=error");

  let update: { error: unknown };
  if (field === "featured") {
    if (enabled && !(record.verification === "verified" && record.visibility === "public" && record.publication_state === "published")) {
      redirect("/admin/achievements?notice=feature-requires-published");
    }
    update = await clientResult.client.from("achievements").update({ featured: enabled }).eq("id", id);
  } else {
    const publicationState = enabled ? "published" : "draft";
    if (enabled && !(record.verification === "verified" && record.visibility === "public")) {
      redirect("/admin/achievements?notice=publish-requires-verified");
    }
    update = await clientResult.client.from("achievements").update({
      publication_state: publicationState,
      published_at: enabled ? new Date().toISOString() : null,
      ...(enabled ? {} : { featured: false }),
    }).eq("id", id);
  }

  if (update.error) redirect("/admin/achievements?notice=error");
  invalidateAchievementPages(record.slug);
  redirect(`/admin/achievements?notice=${field === "featured" ? (enabled ? "featured" : "unfeatured") : (enabled ? "published" : "unpublished")}`);
}

export async function deleteAchievementAction(formData: FormData) {
  await requireAdmin("/admin/achievements");
  const id = String(formData.get("id") ?? "");
  const confirmed = formData.get("confirm") === "yes";
  if (!UUID_PATTERN.test(id) || !confirmed) redirect("/admin/achievements?notice=invalid");

  const clientResult = await getAdminSupabaseClient();
  if (clientResult.status !== "available") redirect("/admin/achievements?notice=unavailable");

  const [{ data: record, error: readError }, timelineCount] = await Promise.all([
    clientResult.client.from("achievements").select("slug,title").eq("id", id).maybeSingle(),
    clientResult.client.from("timeline_events").select("id", { count: "exact", head: true }).eq("achievement_id", id),
  ]);

  if (readError || !record || timelineCount.error) redirect("/admin/achievements?notice=error");
  if ((timelineCount.count ?? 0) > 0) redirect("/admin/achievements?notice=linked-timeline");

  const { error } = await clientResult.client.from("achievements").delete().eq("id", id);
  if (error) redirect("/admin/achievements?notice=error");

  invalidateAchievementPages(record.slug);
  redirect("/admin/achievements?notice=deleted");
}