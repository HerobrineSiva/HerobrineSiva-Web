import "server-only";
import { requireAdmin } from "@/features/auth/server/access";
import {
  knowledgeIconIds,
  knowledgePublicationStates,
  knowledgeResourceTypes,
  knowledgeVisibilities,
  type KnowledgeIconId,
  type KnowledgeNoteRecord,
  type KnowledgePublicationState,
  type KnowledgeReferenceRecord,
  type KnowledgeResourceType,
  type KnowledgeVisibility,
} from "@/features/knowledge/types";
import { getAdminSupabaseClient } from "@/services/database/server";

export type AdminKnowledgeData =
  | { status: "ready"; nodes: KnowledgeNoteRecord[] }
  | { status: "migration_missing" | "unavailable" | "error" };

function isMissingMigrationError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const code = Reflect.get(error, "code");
  return code === "PGRST205" || code === "42P01" || code === "42703";
}

function mapReference(row: Record<string, unknown>): KnowledgeReferenceRecord | null {
  const id = typeof row.id === "string" ? row.id : "";
  const knowledgeNoteId =
    typeof row.knowledge_note_id === "string" ? row.knowledge_note_id : "";
  const title = typeof row.title === "string" ? row.title : "";
  const url = typeof row.url === "string" ? row.url : "";
  const resourceType = knowledgeResourceTypes.includes(
    row.resource_type as KnowledgeResourceType,
  )
    ? (row.resource_type as KnowledgeResourceType)
    : "other";
  const sortOrder =
    typeof row.sort_order === "number" && Number.isFinite(row.sort_order)
      ? row.sort_order
      : 0;

  if (!id || !knowledgeNoteId || !title || !url) return null;
  return { id, knowledgeNoteId, title, url, resourceType, sortOrder };
}

function mapNote(
  row: Record<string, unknown>,
  references: KnowledgeReferenceRecord[],
): KnowledgeNoteRecord | null {
  const id = typeof row.id === "string" ? row.id : "";
  const slug = typeof row.slug === "string" ? row.slug : "";
  const title = typeof row.title === "string" ? row.title : "";
  if (!id || !slug || !title) return null;

  const visibility = knowledgeVisibilities.includes(
    row.visibility as KnowledgeVisibility,
  )
    ? (row.visibility as KnowledgeVisibility)
    : "private";
  const publicationState = knowledgePublicationStates.includes(
    row.publication_state as KnowledgePublicationState,
  )
    ? (row.publication_state as KnowledgePublicationState)
    : "draft";
  const icon = knowledgeIconIds.includes(row.icon as KnowledgeIconId)
    ? (row.icon as KnowledgeIconId)
    : null;

  return {
    id,
    parentId: typeof row.parent_id === "string" ? row.parent_id : null,
    slug,
    title,
    description: typeof row.description === "string" ? row.description : null,
    icon,
    body: typeof row.body === "string" ? row.body : "",
    visibility,
    publicationState,
    sortOrder:
      typeof row.sort_order === "number" && Number.isFinite(row.sort_order)
        ? row.sort_order
        : 0,
    publishedAt: typeof row.published_at === "string" ? row.published_at : null,
    createdAt: typeof row.created_at === "string" ? row.created_at : "",
    updatedAt: typeof row.updated_at === "string" ? row.updated_at : "",
    references,
  };
}

export async function getAdminKnowledgeData(): Promise<AdminKnowledgeData> {
  await requireAdmin("/admin/knowledge");
  const database = await getAdminSupabaseClient();
  if (database.status !== "available") {
    return { status: database.status };
  }

  const [notesResult, refsResult] = await Promise.all([
    database.client
      .from("knowledge_notes")
      .select(
        "id,parent_id,slug,title,description,icon,body,visibility,publication_state,sort_order,published_at,created_at,updated_at",
      )
      .order("sort_order", { ascending: true })
      .order("title", { ascending: true }),
    database.client
      .from("knowledge_references")
      .select("id,knowledge_note_id,title,url,resource_type,sort_order")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  if (notesResult.error || refsResult.error) {
    if (
      isMissingMigrationError(notesResult.error) ||
      isMissingMigrationError(refsResult.error)
    ) {
      return { status: "migration_missing" };
    }
    return { status: "error" };
  }

  const refsByNote = new Map<string, KnowledgeReferenceRecord[]>();
  for (const row of (refsResult.data ?? []) as Record<string, unknown>[]) {
    const mapped = mapReference(row);
    if (!mapped) continue;
    const list = refsByNote.get(mapped.knowledgeNoteId) ?? [];
    list.push(mapped);
    refsByNote.set(mapped.knowledgeNoteId, list);
  }

  const nodes: KnowledgeNoteRecord[] = [];
  for (const row of (notesResult.data ?? []) as Record<string, unknown>[]) {
    const id = typeof row.id === "string" ? row.id : "";
    const mapped = mapNote(row, refsByNote.get(id) ?? []);
    if (mapped) nodes.push(mapped);
  }

  return { status: "ready", nodes };
}
