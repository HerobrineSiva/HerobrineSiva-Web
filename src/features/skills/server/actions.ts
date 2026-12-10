"use server";

import { revalidatePath } from "next/cache";
import { requireFreshAdminMfa } from "@/features/auth/server/fresh-mfa";
import { getAdminSupabaseClient } from "@/services/database/server";
import type { SkillFormValues } from "@/features/skills/server/validation";
import { validateSkillForm } from "@/features/skills/server/validation";

export type SkillActionState = {
  status: "idle" | "invalid" | "unavailable" | "error" | "success";
  fieldErrors?: Partial<Record<keyof SkillFormValues | "mfa_code", string>>;
  message?: string;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type AdminClient = Extract<
  Awaited<ReturnType<typeof getAdminSupabaseClient>>,
  { status: "available" }
>["client"];

type SelectionField =
  | "achievement_ids"
  | "project_ids"
  | "mission_ids"
  | "knowledge_note_ids"
  | "skill_relationships";

type RelatedRecordsResult =
  | { status: "valid" }
  | { status: "invalid" | "error"; field: SelectionField };

async function selectedRecordsExist(
  database: AdminClient,
  selections: readonly {
    table: "achievements" | "projects" | "missions" | "knowledge_notes" | "skills";
    field: SelectionField;
    ids: readonly string[];
  }[],
): Promise<RelatedRecordsResult> {
  for (const { table, field, ids } of selections) {
    if (ids.length === 0) continue;
    const uniqueIds = [...new Set(ids)];
    const result = await database.from(table).select("id").in("id", uniqueIds);
    if (result.error) return { status: "error", field };
    if (result.data?.length !== uniqueIds.length) return { status: "invalid", field };
  }
  return { status: "valid" };
}

type MembershipTable =
  | "achievement_skills"
  | "project_skills"
  | "skill_missions"
  | "skill_knowledge_notes";
type MembershipColumn =
  | "achievement_id"
  | "project_id"
  | "mission_id"
  | "knowledge_note_id";

function readStringProperty(value: unknown, property: string): string {
  if (typeof value !== "object" || value === null) return "";
  const result = Reflect.get(value, property);
  return typeof result === "string" ? result.toLowerCase() : "";
}

async function synchronizeMembership(
  database: AdminClient,
  skillId: string,
  table: MembershipTable,
  relatedColumn: MembershipColumn,
  requestedIds: readonly string[],
): Promise<boolean> {
  const existingResult = await database
    .from(table)
    .select(relatedColumn)
    .eq("skill_id", skillId);
  if (existingResult.error) return false;

  const existingIds = (existingResult.data ?? []).map((row) =>
    readStringProperty(row, relatedColumn),
  );
  const requestedSet = new Set(requestedIds);
  const existingSet = new Set(existingIds);
  const additions = requestedIds.filter((id) => !existingSet.has(id));
  const removals = existingIds.filter((id) => !requestedSet.has(id));

  if (additions.length > 0) {
    const insertResult = await database.from(table).insert(
      additions.map((id) => ({
        skill_id: skillId,
        [relatedColumn]: id,
      })),
    );
    if (insertResult.error) return false;
  }

  if (removals.length > 0) {
    const deleteResult = await database
      .from(table)
      .delete()
      .eq("skill_id", skillId)
      .in(relatedColumn, removals);
    if (deleteResult.error) return false;
  }

  return true;
}

async function synchronizeSkillRelationships(
  database: AdminClient,
  skillId: string,
  requested: SkillFormValues["skill_relationships"],
): Promise<boolean> {
  const existingResult = await database
    .from("skill_relationships")
    .select("related_skill_id,relationship_type")
    .eq("skill_id", skillId);
  if (existingResult.error) return false;

  const existing = (existingResult.data ?? []).map((row) => ({
    related_skill_id: String(row.related_skill_id ?? "").toLowerCase(),
    relationship_type: String(row.relationship_type ?? ""),
  }));
  const keyOf = (relation: { related_skill_id: string; relationship_type: string }) =>
    `${relation.related_skill_id}\u0000${relation.relationship_type}`;
  const requestedKeys = new Set(requested.map(keyOf));
  const existingKeys = new Set(existing.map(keyOf));
  const additions = requested.filter((relation) => !existingKeys.has(keyOf(relation)));
  const removals = existing.filter((relation) => !requestedKeys.has(keyOf(relation)));

  for (const relation of additions) {
    const result = await database.from("skill_relationships").insert({
      skill_id: skillId,
      related_skill_id: relation.related_skill_id,
      relationship_type: relation.relationship_type,
    });
    if (result.error) return false;
  }

  for (const relation of removals) {
    const result = await database
      .from("skill_relationships")
      .delete()
      .eq("skill_id", skillId)
      .eq("related_skill_id", relation.related_skill_id)
      .eq("relationship_type", relation.relationship_type);
    if (result.error) return false;
  }

  return true;
}

function invalidateSkillPages(previousSlug: string | null, slug: string) {
  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/skills");
  revalidatePath("/admin/skills");
  if (previousSlug) revalidatePath(`/skills/${previousSlug}`);
  revalidatePath(`/skills/${slug}`);
}

export async function saveSkillAction(
  _previousState: SkillActionState,
  formData: FormData,
): Promise<SkillActionState> {
  const mfa = await requireFreshAdminMfa(
    formData.getAll("mfa_code"),
    "/admin/skills",
  );
  if (mfa.status !== "verified") {
    return {
      status: mfa.status,
      fieldErrors: mfa.fieldError ? { mfa_code: mfa.fieldError } : undefined,
      message: mfa.message,
    };
  }

  const validation = validateSkillForm(formData);
  if (!validation.success) {
    return {
      status: "invalid",
      fieldErrors: validation.fieldErrors,
      message: "Review the highlighted skill fields.",
    };
  }

  const { values } = validation;
  const databaseResult = await getAdminSupabaseClient();
  if (databaseResult.status !== "available") {
    return {
      status: databaseResult.status === "unavailable" ? "unavailable" : "error",
      message: "Skill storage is unavailable. Check the authenticated database configuration.",
    };
  }

  const relatedRecords = await selectedRecordsExist(databaseResult.client, [
    { table: "achievements", field: "achievement_ids", ids: values.achievement_ids },
    { table: "projects", field: "project_ids", ids: values.project_ids },
    { table: "missions", field: "mission_ids", ids: values.mission_ids },
    { table: "knowledge_notes", field: "knowledge_note_ids", ids: values.knowledge_note_ids },
    {
      table: "skills",
      field: "skill_relationships",
      ids: values.skill_relationships.map((relation) => relation.related_skill_id),
    },
  ]);
  if (relatedRecords.status !== "valid") {
    return {
      status: relatedRecords.status,
      fieldErrors: {
        [relatedRecords.field]:
          relatedRecords.status === "invalid"
            ? "One or more selected related records are unavailable."
            : "The selected related records could not be validated.",
      },
      message:
        relatedRecords.status === "invalid"
          ? "Review the selected relationships and try again."
          : "Related records could not be checked. Try again.",
    };
  }

  const client = databaseResult.client;
  const payload = {
    slug: values.slug,
    title: values.title,
    short_description: values.short_description,
    full_description: values.full_description,
    category: values.category,
    level: values.level,
    importance: values.importance,
    verification: values.verification,
    visibility: values.visibility,
    publication_state: values.publication_state,
    featured: values.featured,
    sort_order: values.sort_order,
  };

  try {
    let skillId = values.id;
    let previousSlug: string | null = null;
    let publishedAt: string | null = null;

    if (skillId) {
      if (!UUID_PATTERN.test(skillId)) {
        return {
          status: "invalid",
          fieldErrors: { id: "The skill identifier is invalid." },
        };
      }
      const existing = await client
        .from("skills")
        .select("slug,publication_state,published_at")
        .eq("id", skillId)
        .maybeSingle();
      if (existing.error || !existing.data) {
        return { status: "error", message: "The skill record could not be found for update." };
      }
      previousSlug = existing.data.slug;
      publishedAt =
        existing.data.publication_state === "published"
          ? existing.data.published_at
          : null;
    }

    const nextPublishedAt =
      values.publication_state === "published"
        ? publishedAt ?? new Date().toISOString()
        : null;

    if (skillId) {
      const update = await client
        .from("skills")
        .update({ ...payload, published_at: nextPublishedAt })
        .eq("id", skillId);
      if (update.error) {
        return { status: "error", message: "The skill record could not be updated." };
      }
    } else {
      const insert = await client
        .from("skills")
        .insert({ ...payload, published_at: nextPublishedAt })
        .select("id")
        .single();
      if (insert.error || !insert.data) {
        return {
          status: "error",
          message: "The skill record could not be created. Check for a duplicate slug or schema validation error.",
        };
      }
      skillId = insert.data.id;
    }

    if (!skillId) {
      return { status: "error", message: "The skill record was not assigned an identifier." };
    }

    const relationshipsSaved = await Promise.all([
      synchronizeMembership(
        client,
        skillId,
        "achievement_skills",
        "achievement_id",
        values.achievement_ids,
      ),
      synchronizeMembership(
        client,
        skillId,
        "project_skills",
        "project_id",
        values.project_ids,
      ),
      synchronizeMembership(
        client,
        skillId,
        "skill_missions",
        "mission_id",
        values.mission_ids,
      ),
      synchronizeMembership(
        client,
        skillId,
        "skill_knowledge_notes",
        "knowledge_note_id",
        values.knowledge_note_ids,
      ),
      synchronizeSkillRelationships(
        client,
        skillId,
        values.skill_relationships,
      ),
    ]);

    if (relationshipsSaved.some((saved) => !saved)) {
      invalidateSkillPages(previousSlug, values.slug);
      return {
        status: "error",
        message:
          "The skill was saved, but one or more relationships could not be synchronized. Some relationship changes may have been applied; review and save again.",
      };
    }

    invalidateSkillPages(previousSlug, values.slug);
    return {
      status: "success",
      message: values.id ? "Skill updated." : "Skill created.",
    };
  } catch {
    return {
      status: "error",
      message: "The skill request could not be completed.",
    };
  }
}
