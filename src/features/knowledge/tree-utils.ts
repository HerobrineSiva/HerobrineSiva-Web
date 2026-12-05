import type {
  KnowledgeNoteRecord,
  KnowledgeTreeNode,
} from "@/features/knowledge/types";

function compareNodes(a: KnowledgeNoteRecord, b: KnowledgeNoteRecord): number {
  if (a.sortOrder !== b.sortOrder) {
    return a.sortOrder - b.sortOrder;
  }
  return a.title.localeCompare(b.title);
}

/**
 * Defense-in-depth ancestor visibility filter:
 * A node is publicly eligible ONLY if it AND every ancestor up to a root (parentId === null)
 * have visibility === "public" and publicationState === "published" with no cycles.
 */
export function filterPublicAncestorEligibleNodes(
  nodes: readonly KnowledgeNoteRecord[],
): KnowledgeNoteRecord[] {
  const byId = new Map<string, KnowledgeNoteRecord>();
  for (const node of nodes) {
    byId.set(node.id, node);
  }

  const memo = new Map<string, boolean>();

  const isEligible = (nodeId: string, visiting: Set<string>): boolean => {
    const cached = memo.get(nodeId);
    if (cached !== undefined) return cached;
    if (visiting.has(nodeId)) return false;

    const node = byId.get(nodeId);
    if (
      !node ||
      node.visibility !== "public" ||
      node.publicationState !== "published"
    ) {
      memo.set(nodeId, false);
      return false;
    }

    if (node.parentId === null) {
      memo.set(nodeId, true);
      return true;
    }

    visiting.add(nodeId);
    const parentOk = isEligible(node.parentId, visiting);
    visiting.delete(nodeId);

    memo.set(nodeId, parentOk);
    return parentOk;
  };

  return nodes.filter((node) => isEligible(node.id, new Set()));
}

/**
 * Builds a deterministic sorted forest of KnowledgeTreeNodes.
 * Orphans whose parentId is missing are safely promoted to root level in admin trees.
 */
export function buildKnowledgeTree(
  nodes: readonly KnowledgeNoteRecord[],
): KnowledgeTreeNode[] {
  const sorted = [...nodes].sort(compareNodes);
  const treeMap = new Map<string, KnowledgeTreeNode>();

  for (const node of sorted) {
    treeMap.set(node.id, { ...node, children: [] });
  }

  const roots: KnowledgeTreeNode[] = [];
  for (const node of sorted) {
    const entry = treeMap.get(node.id)!;
    if (node.parentId && node.parentId !== node.id && treeMap.has(node.parentId)) {
      treeMap.get(node.parentId)!.children.push(entry);
    } else {
      roots.push(entry);
    }
  }

  return roots;
}

/**
 * Checks whether assigning `nextParentId` as the parent of `nodeId` creates a cycle.
 */
export function wouldCreateCycle(
  nodes: readonly Pick<KnowledgeNoteRecord, "id" | "parentId">[],
  nodeId: string,
  nextParentId: string | null,
): boolean {
  if (!nextParentId) return false;
  if (nextParentId === nodeId) return true;

  const parentById = new Map<string, string | null>();
  for (const node of nodes) {
    parentById.set(node.id, node.parentId);
  }

  const visited = new Set<string>([nodeId]);
  let cursor: string | null = nextParentId;
  while (cursor) {
    if (visited.has(cursor)) return true;
    visited.add(cursor);
    cursor = parentById.get(cursor) ?? null;
  }

  return false;
}

export function getDescendantIds(
  nodes: readonly Pick<KnowledgeNoteRecord, "id" | "parentId">[],
  rootId: string,
): Set<string> {
  const childrenByParent = new Map<string, string[]>();
  for (const node of nodes) {
    if (!node.parentId) continue;
    const list = childrenByParent.get(node.parentId) ?? [];
    list.push(node.id);
    childrenByParent.set(node.parentId, list);
  }

  const descendants = new Set<string>();
  const queue = [...(childrenByParent.get(rootId) ?? [])];
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (descendants.has(current)) continue;
    descendants.add(current);
    const next = childrenByParent.get(current);
    if (next) queue.push(...next);
  }

  return descendants;
}

export function getBreadcrumbTrail(
  nodes: readonly KnowledgeNoteRecord[],
  targetId: string,
): KnowledgeNoteRecord[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const trail: KnowledgeNoteRecord[] = [];
  const visited = new Set<string>();
  let cursor: string | null = targetId;

  while (cursor && !visited.has(cursor)) {
    visited.add(cursor);
    const node = byId.get(cursor);
    if (!node) break;
    trail.unshift(node);
    cursor = node.parentId;
  }

  return trail;
}

export function getSiblingNavigation(
  nodes: readonly KnowledgeNoteRecord[],
  target: KnowledgeNoteRecord,
): {
  parent: KnowledgeNoteRecord | null;
  prevSibling: KnowledgeNoteRecord | null;
  nextSibling: KnowledgeNoteRecord | null;
  children: KnowledgeNoteRecord[];
} {
  const sorted = [...nodes].sort(compareNodes);
  const parent = target.parentId
    ? sorted.find((node) => node.id === target.parentId) ?? null
    : null;
  const siblings = sorted.filter((node) => node.parentId === target.parentId);
  const idx = siblings.findIndex((node) => node.id === target.id);
  const prevSibling = idx > 0 ? siblings[idx - 1]! : null;
  const nextSibling =
    idx >= 0 && idx < siblings.length - 1 ? siblings[idx + 1]! : null;
  const children = sorted.filter((node) => node.parentId === target.id);

  return { parent, prevSibling, nextSibling, children };
}
