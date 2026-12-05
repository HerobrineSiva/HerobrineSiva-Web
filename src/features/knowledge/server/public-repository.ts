import "server-only";
import {
  normalizeKnowledgeReferenceUrl,
  validateKnowledgeSlug,
} from "@/features/knowledge/server/validation";
import {
  buildKnowledgeTree,
  filterPublicAncestorEligibleNodes,
  getBreadcrumbTrail,
  getSiblingNavigation,
} from "@/features/knowledge/tree-utils";
import {
  knowledgeIconIds,
  knowledgeResourceTypes,
  type KnowledgeIconId,
  type KnowledgeNoteRecord,
  type KnowledgeReferenceRecord,
  type KnowledgeResourceType,
  type KnowledgeTreeNode,
} from "@/features/knowledge/types";
import { getPublicSupabaseClient } from "@/services/database/server";

export type PublicKnowledgeTreeResult =
  | { status: "ready"; nodes: KnowledgeNoteRecord[]; tree: KnowledgeTreeNode[] }
  | { status: "unavailable" | "error" };

export type PublicKnowledgeBranchDetail = {
  node: KnowledgeNoteRecord;
  breadcrumbs: KnowledgeNoteRecord[];
  parent: KnowledgeNoteRecord | null;
  prevSibling: KnowledgeNoteRecord | null;
  nextSibling: KnowledgeNoteRecord | null;
  children: KnowledgeNoteRecord[];
};

function isMissingTableError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const code = Reflect.get(error, "code");
  return code === "PGRST205" || code === "42P01";
}

function mapPublicReference(
  row: Record<string, unknown>,
): KnowledgeReferenceRecord | null {
  const id = typeof row.id === "string" ? row.id : "";
  const knowledgeNoteId =
    typeof row.knowledge_note_id === "string" ? row.knowledge_note_id : "";
  const title = typeof row.title === "string" ? row.title.trim() : "";
  const url = normalizeKnowledgeReferenceUrl(row.url);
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

function mapPublicNote(row: Record<string, unknown>): KnowledgeNoteRecord | null {
  const id = typeof row.id === "string" ? row.id : "";
  const slug = typeof row.slug === "string" ? row.slug : "";
  const title = typeof row.title === "string" ? row.title.trim() : "";
  if (
    !id ||
    !slug ||
    !title ||
    row.visibility !== "public" ||
    row.publication_state !== "published"
  ) {
    return null;
  }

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
    visibility: "public",
    publicationState: "published",
    sortOrder:
      typeof row.sort_order === "number" && Number.isFinite(row.sort_order)
        ? row.sort_order
        : 0,
    publishedAt: typeof row.published_at === "string" ? row.published_at : null,
    createdAt: typeof row.created_at === "string" ? row.created_at : "",
    updatedAt: typeof row.updated_at === "string" ? row.updated_at : "",
    references: [],
  };
}

export async function getPublicKnowledgeTree(): Promise<PublicKnowledgeTreeResult> {
  const database = getPublicSupabaseClient();
  if (database.status !== "available") {
    return { status: database.status };
  }

  const notesResult = await database.client
    .from("knowledge_notes")
    .select(
      "id,parent_id,slug,title,description,icon,body,visibility,publication_state,sort_order,published_at,created_at,updated_at",
    )
    .eq("visibility", "public")
    .eq("publication_state", "published")
    .order("sort_order", { ascending: true })
    .order("title", { ascending: true });

  if (notesResult.error) {
    if (isMissingTableError(notesResult.error)) {
      return { status: "ready", nodes: [], tree: [] };
    }
    return { status: "error" };
  }

  const rawNotes: KnowledgeNoteRecord[] = [];
  for (const row of (notesResult.data ?? []) as Record<string, unknown>[]) {
    const mapped = mapPublicNote(row);
    if (mapped) rawNotes.push(mapped);
  }

  // Enforce full ancestor visibility even if a row bypassed DB-level checks.
  const eligibleNodes = filterPublicAncestorEligibleNodes(rawNotes);
  if (eligibleNodes.length === 0) {
    return { status: "ready", nodes: [], tree: [] };
  }

  const eligibleIds = eligibleNodes.map((node) => node.id);
  const refsResult = await database.client
    .from("knowledge_references")
    .select("id,knowledge_note_id,title,url,resource_type,sort_order")
    .in("knowledge_note_id", eligibleIds)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (!refsResult.error && Array.isArray(refsResult.data)) {
    const refsByNote = new Map<string, KnowledgeReferenceRecord[]>();
    for (const row of refsResult.data as Record<string, unknown>[]) {
      const mapped = mapPublicReference(row);
      if (!mapped) continue;
      const list = refsByNote.get(mapped.knowledgeNoteId) ?? [];
      list.push(mapped);
      refsByNote.set(mapped.knowledgeNoteId, list);
    }

    for (const node of eligibleNodes) {
      node.references = refsByNote.get(node.id) ?? [];
    }
  } else if (refsResult.error && !isMissingTableError(refsResult.error)) {
    return { status: "error" };
  }

  return {
    status: "ready",
    nodes: eligibleNodes,
    tree: buildKnowledgeTree(eligibleNodes),
  };
}

export async function getPublicKnowledgeBranchBySlug(
  rawSlug: string,
): Promise<PublicKnowledgeBranchDetail | null> {
  const slug = validateKnowledgeSlug(rawSlug);
  if (!slug) return null;

  const result = await getPublicKnowledgeTree();
  if (result.status !== "ready") return null;

  const node = result.nodes.find((candidate) => candidate.slug === slug);
  if (!node) return null;

  const breadcrumbs = getBreadcrumbTrail(result.nodes, node.id);
  const { parent, prevSibling, nextSibling, children } = getSiblingNavigation(
    result.nodes,
    node,
  );

  return {
    node,
    breadcrumbs,
    parent,
    prevSibling,
    nextSibling,
    children,
  };
}
