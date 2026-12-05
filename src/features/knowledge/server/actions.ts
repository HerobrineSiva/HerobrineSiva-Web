"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/features/auth/server/access";
import { requireFreshAdminMfa } from "@/features/auth/server/fresh-mfa";
import {
  isValidUuid,
  validateKnowledgeNoteInput,
} from "@/features/knowledge/server/validation";
import { wouldCreateCycle } from "@/features/knowledge/tree-utils";
import {
  knowledgePublicationStates,
  knowledgeVisibilities,
  type KnowledgePublicationState,
  type KnowledgeVisibility,
} from "@/features/knowledge/types";
import { getAdminSupabaseClient } from "@/services/database/server";

export type KnowledgeActionResult =
  | { status: "success"; message: string; nodeId?: string; slug?: string }
  | {
      status: "invalid" | "unavailable" | "error";
      message: string;
      fieldErrors?: Record<string, string>;
    };

function revalidateKnowledgePages(
  slugs: readonly (string | null | undefined)[] = [],
) {
  revalidatePath("/");
  revalidatePath("/knowledge");
  revalidatePath("/admin/knowledge");
  revalidatePath("/skills");
  for (const slug of slugs) {
    if (slug) revalidatePath(`/knowledge/${slug}`);
  }
}

function isMissingMigrationError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const code = Reflect.get(error, "code");
  return code === "PGRST205" || code === "PGRST202" || code === "42P01" || code === "42703";
}

function getDbErrorMessage(error: unknown, fallback: string): string {
  if (typeof error === "object" && error !== null) {
    const code = Reflect.get(error, "code");
    if (code === "23505") {
      return "A knowledge branch with this slug already exists.";
    }
    if (code === "23514") {
      return "Circular or invalid parent-child hierarchy is not permitted.";
    }
    if (code === "23503") {
      return "A referenced parent or child branch prevented this operation.";
    }
    if (code === "22023") {
      return "The submitted branch ordering or reference list is incomplete or invalid.";
    }
    if (code === "PGRST202") {
      return "Knowledge Archive database migration is not installed yet.";
    }
  }
  return fallback;
}

export async function saveKnowledgeNodeAction(
  rawInput: unknown,
): Promise<KnowledgeActionResult> {
  await requireAdmin("/admin/knowledge");

  const validation = validateKnowledgeNoteInput(rawInput);
  if (!validation.success) {
    return {
      status: "invalid",
      message: validation.message,
      fieldErrors: validation.fieldErrors,
    };
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return {
      status: database.status,
      message:
        database.status === "unavailable"
          ? "Knowledge storage is unavailable. No changes were made."
          : "Could not connect to the Knowledge database.",
    };
  }

  const { values } = validation;
  const existingResult = await database.client
    .from("knowledge_notes")
    .select("id,parent_id,slug");

  if (existingResult.error) {
    return {
      status: "error",
      message: isMissingMigrationError(existingResult.error)
        ? "Knowledge Archive database migration is not installed yet."
        : "Existing knowledge branches could not be loaded.",
    };
  }

  const allNodes = (existingResult.data ?? []).map((row) => ({
    id: String(row.id ?? "").toLowerCase(),
    parentId:
      typeof row.parent_id === "string" ? row.parent_id.toLowerCase() : null,
    slug: String(row.slug ?? ""),
  }));

  if (values.parentId && !allNodes.some((node) => node.id === values.parentId)) {
    return {
      status: "invalid",
      message: "The selected parent branch does not exist.",
      fieldErrors: { parentId: "Choose an existing parent branch." },
    };
  }

  const duplicateSlugNode = allNodes.find(
    (node) => node.slug === values.slug && node.id !== values.id,
  );
  if (duplicateSlugNode) {
    return {
      status: "invalid",
      message: "A branch with this slug already exists.",
      fieldErrors: { slug: "Choose a unique slug for this branch." },
    };
  }

  let existingNode: (typeof allNodes)[number] | undefined;
  if (values.id) {
    existingNode = allNodes.find((node) => node.id === values.id);
    if (!existingNode) {
      return {
        status: "error",
        message: "The selected branch could not be found.",
      };
    }

    if (wouldCreateCycle(allNodes, values.id, values.parentId)) {
      return {
        status: "invalid",
        message: "Circular parent-child relationships are not allowed.",
        fieldErrors: {
          parentId: "Cannot move a branch inside itself or one of its descendants.",
        },
      };
    }
  }

  const { data: savedId, error } = await database.client.rpc(
    "save_knowledge_branch_with_references",
    {
      p_id: values.id ?? null,
      p_parent_id: values.parentId,
      p_slug: values.slug,
      p_title: values.title,
      p_description: values.description,
      p_icon: values.icon,
      p_body: values.body,
      p_visibility: values.visibility,
      p_publication_state: values.publicationState,
      p_sort_order: values.sortOrder,
      p_references: values.references,
    },
  );

  if (error || typeof savedId !== "string" || !isValidUuid(savedId)) {
    return {
      status: "error",
      message: getDbErrorMessage(
        error,
        "The knowledge branch and its references could not be saved.",
      ),
    };
  }

  revalidateKnowledgePages([existingNode?.slug, values.slug]);
  return {
    status: "success",
    message:
      values.publicationState === "published" && values.visibility === "public"
        ? "Knowledge branch saved and published."
        : "Knowledge branch saved as draft.",
    nodeId: savedId,
    slug: values.slug,
  };
}

export async function setKnowledgePublicationAction(
  nodeId: string,
  publicationState: KnowledgePublicationState,
  visibility?: KnowledgeVisibility,
): Promise<KnowledgeActionResult> {
  await requireAdmin("/admin/knowledge");

  if (
    !isValidUuid(nodeId) ||
    !knowledgePublicationStates.includes(publicationState) ||
    (visibility !== undefined && !knowledgeVisibilities.includes(visibility))
  ) {
    return { status: "invalid", message: "Invalid publication parameters." };
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return {
      status: database.status,
      message: "Knowledge storage is unavailable.",
    };
  }

  const existing = await database.client
    .from("knowledge_notes")
    .select("slug,published_at")
    .eq("id", nodeId)
    .maybeSingle();

  if (existing.error || !existing.data) {
    return { status: "error", message: "The knowledge branch was not found." };
  }

  const updatePayload: Record<string, unknown> = {
    publication_state: publicationState,
    published_at:
      publicationState === "published"
        ? existing.data.published_at ?? new Date().toISOString()
        : null,
  };
  if (visibility !== undefined) {
    updatePayload.visibility = visibility;
  }

  const updated = await database.client
    .from("knowledge_notes")
    .update(updatePayload)
    .eq("id", nodeId);

  if (updated.error) {
    return {
      status: "error",
      message: "Publication state could not be updated.",
    };
  }

  const slug = typeof existing.data.slug === "string" ? existing.data.slug : null;
  revalidateKnowledgePages([slug]);
  return {
    status: "success",
    message:
      publicationState === "published"
        ? "Branch published."
        : "Branch unpublished.",
    nodeId,
    slug: slug ?? undefined,
  };
}

export async function reorderKnowledgeSiblingsAction(
  parentId: string | null,
  orderedIds: readonly string[],
): Promise<KnowledgeActionResult> {
  await requireAdmin("/admin/knowledge");

  if (parentId !== null && !isValidUuid(parentId)) {
    return { status: "invalid", message: "Invalid parent branch identifier." };
  }
  const normalizedIds = orderedIds.map((id) => id.trim().toLowerCase());
  const uniqueIds = [...new Set(normalizedIds)];
  if (
    uniqueIds.length === 0 ||
    uniqueIds.length !== orderedIds.length ||
    uniqueIds.some((id) => !isValidUuid(id))
  ) {
    return { status: "invalid", message: "Invalid sibling ordering list." };
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return {
      status: database.status,
      message: "Knowledge storage is unavailable.",
    };
  }

  const normalizedParent = parentId ? parentId.trim().toLowerCase() : null;
  const siblingsQuery = normalizedParent
    ? database.client
        .from("knowledge_notes")
        .select("id,parent_id")
        .eq("parent_id", normalizedParent)
    : database.client
        .from("knowledge_notes")
        .select("id,parent_id")
        .is("parent_id", null);

  const siblingsResult = await siblingsQuery;
  if (siblingsResult.error || !Array.isArray(siblingsResult.data)) {
    return { status: "error", message: "Sibling branches could not be verified." };
  }

  const expectedSet = new Set(
    siblingsResult.data.map((row) => String(row.id ?? "").toLowerCase()),
  );
  if (
    expectedSet.size !== uniqueIds.length ||
    uniqueIds.some((id) => !expectedSet.has(id))
  ) {
    return {
      status: "invalid",
      message:
        "Sibling ordering list must include every branch under the selected parent without foreign branches.",
    };
  }

  const { error } = await database.client.rpc("move_knowledge_branch", {
    p_node_id: uniqueIds[0],
    p_new_parent_id: normalizedParent,
    p_ordered_target_ids: uniqueIds,
  });

  if (error) {
    return {
      status: "error",
      message: getDbErrorMessage(error, "Branch order could not be saved."),
    };
  }

  revalidateKnowledgePages();
  return { status: "success", message: "Branch order updated." };
}

export async function moveKnowledgeNodeAction(
  nodeId: string,
  newParentId: string | null,
  orderedTargetIds?: readonly string[],
): Promise<KnowledgeActionResult> {
  await requireAdmin("/admin/knowledge");

  if (!isValidUuid(nodeId) || (newParentId !== null && !isValidUuid(newParentId))) {
    return { status: "invalid", message: "Invalid branch identifiers for move." };
  }

  let normalizedOrderedTargetIds: string[] | null = null;
  if (orderedTargetIds !== undefined) {
    const normalized = orderedTargetIds.map((id) => id.trim().toLowerCase());
    const unique = [...new Set(normalized)];
    if (
      unique.length === 0 ||
      unique.length !== orderedTargetIds.length ||
      unique.some((id) => !isValidUuid(id))
    ) {
      return {
        status: "invalid",
        message: "Target sibling ordering list contains invalid or duplicate identifiers.",
      };
    }
    normalizedOrderedTargetIds = unique;
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return {
      status: database.status,
      message: "Knowledge storage is unavailable.",
    };
  }

  const allResult = await database.client
    .from("knowledge_notes")
    .select("id,parent_id,slug");

  if (allResult.error || !Array.isArray(allResult.data)) {
    return { status: "error", message: "Knowledge hierarchy could not be loaded." };
  }

  const nodes = allResult.data.map((row) => ({
    id: String(row.id ?? "").toLowerCase(),
    parentId:
      typeof row.parent_id === "string" ? row.parent_id.toLowerCase() : null,
    slug: String(row.slug ?? ""),
  }));

  const normalizedNodeId = nodeId.trim().toLowerCase();
  const normalizedParentId = newParentId ? newParentId.trim().toLowerCase() : null;

  const movingNode = nodes.find((n) => n.id === normalizedNodeId);
  if (!movingNode) {
    return { status: "error", message: "The branch to move was not found." };
  }
  if (normalizedParentId && !nodes.some((n) => n.id === normalizedParentId)) {
    return { status: "invalid", message: "The target parent branch does not exist." };
  }
  if (wouldCreateCycle(nodes, normalizedNodeId, normalizedParentId)) {
    return {
      status: "invalid",
      message: "Cannot move a branch inside itself or one of its descendants.",
    };
  }

  if (normalizedOrderedTargetIds !== null) {
    const expectedSiblings = new Set(
      nodes
        .filter(
          (node) =>
            node.parentId === normalizedParentId || node.id === normalizedNodeId,
        )
        .map((node) => node.id),
    );

    if (
      normalizedOrderedTargetIds.length !== expectedSiblings.size ||
      normalizedOrderedTargetIds.some((id) => !expectedSiblings.has(id))
    ) {
      return {
        status: "invalid",
        message:
          "Target sibling ordering must match the complete set of branches under the target parent.",
      };
    }
  }

  const { error } = await database.client.rpc("move_knowledge_branch", {
    p_node_id: normalizedNodeId,
    p_new_parent_id: normalizedParentId,
    p_ordered_target_ids: normalizedOrderedTargetIds,
  });

  if (error) {
    return {
      status: "error",
      message: getDbErrorMessage(error, "The branch could not be moved."),
    };
  }

  revalidateKnowledgePages([movingNode.slug]);
  return { status: "success", message: "Branch moved." };
}

export async function deleteKnowledgeNodeAction(
  nodeId: string,
  code: unknown,
): Promise<KnowledgeActionResult> {
  const mfa = await requireFreshAdminMfa([code], "/admin/knowledge");
  if (mfa.status !== "verified") {
    return { status: mfa.status, message: mfa.message };
  }

  if (!isValidUuid(nodeId)) {
    return { status: "invalid", message: "Invalid knowledge branch identifier." };
  }

  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return {
      status: database.status,
      message: "Knowledge storage is unavailable. No branch was deleted.",
    };
  }

  const [targetResult, childrenResult] = await Promise.all([
    database.client
      .from("knowledge_notes")
      .select("id,slug")
      .eq("id", nodeId)
      .maybeSingle(),
    database.client
      .from("knowledge_notes")
      .select("id")
      .eq("parent_id", nodeId)
      .limit(1),
  ]);

  if (targetResult.error || childrenResult.error) {
    return {
      status: "error",
      message: "Branch relationships could not be checked. Nothing was deleted.",
    };
  }
  if (!targetResult.data) {
    return { status: "error", message: "The knowledge branch was not found." };
  }
  if (Array.isArray(childrenResult.data) && childrenResult.data.length > 0) {
    return {
      status: "error",
      message:
        "This branch has child branches. Move or delete its child branches before deleting it.",
    };
  }

  const { error } = await database.client
    .from("knowledge_notes")
    .delete()
    .eq("id", nodeId);

  if (error) {
    return {
      status: "error",
      message: getDbErrorMessage(
        error,
        "The knowledge branch could not be deleted.",
      ),
    };
  }

  const slug =
    typeof targetResult.data.slug === "string" ? targetResult.data.slug : null;
  revalidateKnowledgePages([slug]);
  return { status: "success", message: "Knowledge branch deleted." };
}
