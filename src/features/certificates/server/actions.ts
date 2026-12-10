"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/features/auth/server/access";
import { requireFreshAdminMfa } from "@/features/auth/server/fresh-mfa";
import { getAdminSupabaseClient } from "@/services/database/server";
import { createAdminSignedUrl, deleteMediaFile, uploadMedia } from "@/services/storage/server";
import { validateCertificateForm } from "@/features/certificates/server/validation";

export type CertificateActionState = {
  status: "idle" | "invalid" | "unavailable" | "error" | "success";
  fieldErrors?: Record<string, string>;
  message?: string;
};

export type CertificateDocumentActionResult = {
  success: boolean;
  message: string;
  mediaId?: string;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function relationTargetsExist(
  database: Extract<Awaited<ReturnType<typeof getAdminSupabaseClient>>, { status: "available" }>["client"],
  table: "achievements" | "skills" | "projects",
  ids: string[],
) {
  if (ids.length === 0) return true;
  const result = await database.from(table).select("id").in("id", ids);
  return !result.error && (result.data?.length ?? 0) === ids.length;
}

async function validateMediaTargets(
  database: Extract<Awaited<ReturnType<typeof getAdminSupabaseClient>>, { status: "available" }>["client"],
  certificateId: string | undefined,
  mediaIds: string[],
) {
  if (mediaIds.length === 0) return true;

  const [mediaResult, existingLinks] = await Promise.all([
    database.from("media").select("id,state").in("id", mediaIds),
    certificateId
      ? database.from("certificate_media").select("media_id").eq("certificate_id", certificateId)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (mediaResult.error || existingLinks.error || (mediaResult.data?.length ?? 0) !== mediaIds.length) {
    return false;
  }

  const existingMediaIds = new Set((existingLinks.data ?? []).map((link) => link.media_id));
  return (mediaResult.data ?? []).every(
    (media) => media.state === "ready" || existingMediaIds.has(media.id),
  );
}

async function synchronizeRelation(
  database: Extract<Awaited<ReturnType<typeof getAdminSupabaseClient>>, { status: "available" }>["client"],
  table: "certificate_achievements" | "certificate_skills" | "certificate_projects" | "certificate_media",
  certificateId: string,
  relatedColumn: "achievement_id" | "skill_id" | "project_id" | "media_id",
  requestedIds: string[],
) {
  const existingResult = await database
    .from(table)
    .select(relatedColumn)
    .eq("certificate_id", certificateId);

  if (existingResult.error) return false;

  const existingIds = (existingResult.data ?? []).map((row) =>
    String(Object.values(row)[0] ?? ""),
  );
  const additions = requestedIds.filter((id) => !existingIds.includes(id));
  const removals = existingIds.filter((id) => !requestedIds.includes(id));

  if (additions.length > 0) {
    const rows = additions.map((id) =>
      table === "certificate_media"
        ? { certificate_id: certificateId, [relatedColumn]: id, purpose: "evidence" }
        : { certificate_id: certificateId, [relatedColumn]: id },
    );
    const insertResult = await database.from(table).insert(rows);
    if (insertResult.error) return false;
  }

  if (removals.length > 0) {
    const deleteResult = await database
      .from(table)
      .delete()
      .eq("certificate_id", certificateId)
      .in(relatedColumn, removals);
    if (deleteResult.error) return false;
  }

  return true;
}

function invalidateCertificatePages(previousSlug: string | null, slug: string) {
  revalidatePath("/admin");
  revalidatePath("/admin/certificates");
  revalidatePath("/certificates");
  if (previousSlug) revalidatePath(`/certificates/${previousSlug}`);
  revalidatePath(`/certificates/${slug}`);
}

async function certificateSlug(database: Extract<Awaited<ReturnType<typeof getAdminSupabaseClient>>, { status: "available" }>['client'], certificateId: string) {
  const { data, error } = await database.from("certificates").select("slug").eq("id", certificateId).maybeSingle();
  return !error && data ? data.slug : null;
}

/** Uploads first, then links the file. These are separate systems and not atomic. */
export async function uploadCertificateDocumentAction(formData: FormData): Promise<CertificateDocumentActionResult> {
  const mfa = await requireFreshAdminMfa(
    formData.getAll("mfa_code"),
    "/admin/certificates",
  );
  if (mfa.status !== "verified") {
    return { success: false, message: mfa.message };
  }

  const certificateId = formData.get("certificate_id");
  const role = formData.get("media_role");
  const file = formData.get("document");
  if (typeof certificateId !== "string" || !UUID_PATTERN.test(certificateId) || (role !== "primary" && role !== "evidence") || !(file instanceof File) || file.size === 0) {
    return { success: false, message: "Choose a certificate, a document role, and a non-empty file." };
  }
  const database = await getAdminSupabaseClient();
  if (database.status !== "available") return { success: false, message: "Admin database credentials are unavailable." };
  const slug = await certificateSlug(database.client, certificateId);
  if (!slug) return { success: false, message: "The certificate record was not found." };

  const upload = await uploadMedia({
    fileBuffer: Buffer.from(await file.arrayBuffer()),
    originalFilename: file.name,
    declaredMimeType: file.type || undefined,
    folder: "certificates",
    visibility: "public",
    state: "ready",
  });
  if (!upload.success) return { success: false, message: upload.error };

  const cleanup = async (reason: string) => {
    const deleted = await deleteMediaFile(upload.media.id);
    return { success: false, message: deleted.success ? `${reason} The uploaded file was cleaned up.` : `${reason} Cleanup also failed; investigate storage path ${upload.media.storage_path}.` };
  };
  if (role === "evidence") {
    const { error } = await database.client.from("certificate_media").insert({ certificate_id: certificateId, media_id: upload.media.id, purpose: "evidence", media_role: "evidence" });
    if (error) return cleanup("The uploaded file could not be linked as supporting evidence.");
  } else {
    const { data: previous, error: previousError } = await database.client.from("certificate_media").select("media_id").eq("certificate_id", certificateId).eq("media_role", "primary").maybeSingle();
    if (previousError) return cleanup("The existing primary document could not be checked.");
    if (previous) {
      const { error } = await database.client.from("certificate_media").update({ media_role: "evidence" }).eq("certificate_id", certificateId).eq("media_id", previous.media_id);
      if (error) return cleanup("The previous primary document could not be demoted.");
    }
    const { error: linkError } = await database.client.from("certificate_media").insert({ certificate_id: certificateId, media_id: upload.media.id, purpose: "evidence", media_role: "primary" });
    if (linkError) {
      const restored = previous
        ? await database.client.from("certificate_media").update({ media_role: "primary" }).eq("certificate_id", certificateId).eq("media_id", previous.media_id)
        : { error: null };
      const suffix = restored.error ? " The previous primary could not be restored; review the certificate media relationships." : " The previous primary was restored.";
      return cleanup(`The uploaded file could not be made the primary document.${suffix}`);
    }
  }
  invalidateCertificatePages(null, slug);
  return { success: true, message: role === "primary" ? "Primary document uploaded; any prior primary is retained as evidence." : "Supporting evidence uploaded.", mediaId: upload.media.id };
}

export async function removeCertificateDocumentAssociationAction(
  certificateId: string,
  mediaId: string,
  code: unknown,
): Promise<CertificateDocumentActionResult> {
  const mfa = await requireFreshAdminMfa([code], "/admin/certificates");
  if (mfa.status !== "verified") {
    return { success: false, message: mfa.message };
  }
  if (!UUID_PATTERN.test(certificateId) || !UUID_PATTERN.test(mediaId)) return { success: false, message: "Invalid certificate or media identifier." };
  const database = await getAdminSupabaseClient();
  if (database.status !== "available") return { success: false, message: "Admin database credentials are unavailable." };
  const slug = await certificateSlug(database.client, certificateId);
  if (!slug) return { success: false, message: "The certificate record was not found." };
  const { error } = await database.client.from("certificate_media").delete().eq("certificate_id", certificateId).eq("media_id", mediaId);
  if (error) return { success: false, message: "The document relationship could not be removed; the stored file was left untouched." };
  invalidateCertificatePages(null, slug);
  return { success: true, message: "Document relationship removed; the stored media object was preserved." };
}

export async function getCertificateDocumentPreviewAction(certificateId: string, mediaId: string): Promise<CertificateDocumentActionResult & { signedUrl?: string; expiresAt?: number }> {
  await requireAdmin("/admin/certificates");
  if (!UUID_PATTERN.test(certificateId) || !UUID_PATTERN.test(mediaId)) return { success: false, message: "Invalid certificate or media identifier." };
  const database = await getAdminSupabaseClient();
  if (database.status !== "available") return { success: false, message: "Admin database credentials are unavailable." };
  const { data, error } = await database.client.from("certificate_media").select("media:media_id(storage_path)").eq("certificate_id", certificateId).eq("media_id", mediaId).maybeSingle();
  const media = data?.media as unknown as { storage_path?: string } | null;
  if (error || !media?.storage_path) return { success: false, message: "The requested document is not linked to this certificate." };
  const preview = await createAdminSignedUrl(media.storage_path, 900);
  return preview.success ? { success: true, message: "Preview URL generated; it expires in 15 minutes.", signedUrl: preview.signedUrl, expiresAt: preview.expiresAt } : { success: false, message: preview.error };
}

export async function saveCertificateAction(
  _previousState: CertificateActionState,
  formData: FormData,
): Promise<CertificateActionState> {
  const mfa = await requireFreshAdminMfa(
    formData.getAll("mfa_code"),
    "/admin/certificates",
  );
  if (mfa.status !== "verified") {
    return {
      status: mfa.status,
      fieldErrors: mfa.fieldError ? { mfa_code: mfa.fieldError } : undefined,
      message: mfa.message,
    };
  }

  const validation = validateCertificateForm(formData);
  if (!validation.success) {
    return { status: "invalid", fieldErrors: validation.fieldErrors, message: "Review the highlighted certificate fields." };
  }

  const values = validation.values;
  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return { status: database.status === "unavailable" ? "unavailable" : "error", message: "Certificate storage is unavailable. Check the authenticated database configuration." };
  }

  if (values.id && !UUID_PATTERN.test(values.id)) {
    return { status: "invalid", fieldErrors: { id: "The certificate identifier is invalid." } };
  }

  const [achievementsValid, skillsValid, projectsValid, mediaValid] = await Promise.all([
    relationTargetsExist(database.client, "achievements", values.achievement_ids),
    relationTargetsExist(database.client, "skills", values.skill_ids),
    relationTargetsExist(database.client, "projects", values.project_ids),
    validateMediaTargets(database.client, values.id, values.media_ids),
  ]);

  if (!achievementsValid || !skillsValid || !projectsValid || !mediaValid) {
    return {
      status: "invalid",
      fieldErrors: { id: "A selected related record is unavailable, or selected media is not ready for a new association." },
      message: "Review the selected relationships and media evidence.",
    };
  }

  let certificateId = values.id;
  let previousSlug: string | null = null;
  const certificateValues = {
    slug: values.slug,
    title: values.title,
    issuer: values.issuer,
    description: values.description,
    issued_on: values.issued_on,
    verification: values.verification,
    visibility: values.visibility,
    publication_state: values.publication_state,
    featured: values.featured,
    sort_order: values.sort_order,
  };

  if (certificateId) {
    const { data: existing, error: readError } = await database.client
      .from("certificates")
      .select("id,slug")
      .eq("id", certificateId)
      .maybeSingle();
    if (readError || !existing) {
      return { status: "error", message: "The certificate record could not be found for update." };
    }
    previousSlug = existing.slug;
    const { error: updateError } = await database.client
      .from("certificates")
      .update(certificateValues)
      .eq("id", certificateId);
    if (updateError) return { status: "error", message: "The certificate core record could not be updated." };
  } else {
    const { data: created, error: insertError } = await database.client
      .from("certificates")
      .insert(certificateValues)
      .select("id")
      .single();
    if (insertError || !created) return { status: "error", message: "The certificate core record could not be created." };
    certificateId = created.id;
  }

  if (!certificateId) {
    return { status: "error", message: "The certificate record was not assigned an identifier." };
  }

  const metadataResult = await database.client.from("certificate_private_metadata").upsert(
    {
      certificate_id: certificateId,
      credential_reference: values.credential_reference,
      private_notes: values.private_notes,
    },
    { onConflict: "certificate_id" },
  );
  if (metadataResult.error) {
    invalidateCertificatePages(previousSlug, values.slug);
    return { status: "error", message: "The certificate record was saved, but its private metadata could not be saved. No relationship changes were attempted." };
  }

  const relationshipsSaved = await Promise.all([
    synchronizeRelation(database.client, "certificate_achievements", certificateId, "achievement_id", values.achievement_ids),
    synchronizeRelation(database.client, "certificate_skills", certificateId, "skill_id", values.skill_ids),
    synchronizeRelation(database.client, "certificate_projects", certificateId, "project_id", values.project_ids),
    synchronizeRelation(database.client, "certificate_media", certificateId, "media_id", values.media_ids),
  ]);
  if (relationshipsSaved.some((saved) => !saved)) {
    invalidateCertificatePages(previousSlug, values.slug);
    return { status: "error", message: "The certificate and private metadata were saved, but one or more relationship updates failed. Existing links may be partially updated; review and save again." };
  }

  invalidateCertificatePages(previousSlug, values.slug);
  return { status: "success", message: certificateId === values.id ? "Certificate updated." : "Certificate created." };
}

export async function deleteCertificateAction(
  certificateId: string,
  code: unknown,
): Promise<CertificateActionState> {
  const mfa = await requireFreshAdminMfa([code], "/admin/certificates");
  if (mfa.status !== "verified") {
    return {
      status: mfa.status,
      fieldErrors: mfa.fieldError ? { mfa_code: mfa.fieldError } : undefined,
      message: mfa.message,
    };
  }
  if (!UUID_PATTERN.test(certificateId)) {
    return {
      status: "invalid",
      fieldErrors: { id: "The certificate identifier is invalid." },
      message: "The certificate could not be deleted.",
    };
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return {
      status: database.status === "unavailable" ? "unavailable" : "error",
      message: "Certificate storage is unavailable. No records were changed.",
    };
  }

  const [
    certificateResult,
    privateMetadataResult,
    achievementLinks,
    skillLinks,
    projectLinks,
    mediaLinks,
    timelineLinks,
  ] = await Promise.all([
    database.client
      .from("certificates")
      .select("id,slug")
      .eq("id", certificateId)
      .maybeSingle(),
    database.client
      .from("certificate_private_metadata")
      .select("certificate_id")
      .eq("certificate_id", certificateId),
    database.client
      .from("certificate_achievements")
      .select("achievement_id")
      .eq("certificate_id", certificateId),
    database.client
      .from("certificate_skills")
      .select("skill_id")
      .eq("certificate_id", certificateId),
    database.client
      .from("certificate_projects")
      .select("project_id")
      .eq("certificate_id", certificateId),
    database.client
      .from("certificate_media")
      .select("media_id")
      .eq("certificate_id", certificateId),
    database.client
      .from("timeline_events")
      .select("id")
      .eq("certificate_id", certificateId),
  ]);
  if (
    certificateResult.error ||
    privateMetadataResult.error ||
    achievementLinks.error ||
    skillLinks.error ||
    projectLinks.error ||
    mediaLinks.error ||
    timelineLinks.error
  ) {
    return {
      status: "error",
      message:
        "Certificate relationships could not be checked. Nothing was deleted.",
    };
  }
  if (!certificateResult.data) {
    return { status: "error", message: "The certificate record was not found." };
  }
  if ((timelineLinks.data?.length ?? 0) > 0) {
    return {
      status: "error",
      message:
        "This certificate is linked to timeline entries. Remove those references before deleting it; no records were changed.",
    };
  }

  const { data: deleted, error: deleteError } = await database.client
    .from("certificates")
    .delete()
    .eq("id", certificateId)
    .select("id")
    .maybeSingle();
  if (deleteError || !deleted) {
    return {
      status: "error",
      message: "The certificate could not be deleted. No media files were removed.",
    };
  }

  invalidateCertificatePages(certificateResult.data.slug, certificateResult.data.slug);
  return {
    status: "success",
    message:
      "Certificate deleted. Its private metadata and association rows were removed; related records and media files remain.",
  };
}
