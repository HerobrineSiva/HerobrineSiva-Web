"use client";

import { useMemo, useState } from "react";
import { KnowledgeTreeNodeRow } from "@/features/knowledge/components/knowledge-tree-node";
import { buildKnowledgeTree } from "@/features/knowledge/tree-utils";
import type {
  KnowledgeNoteRecord,
  KnowledgeTreeNode,
} from "@/features/knowledge/types";

type KnowledgeTreeEditorProps = {
  nodes: readonly KnowledgeNoteRecord[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onAddRoot: () => void;
  onAddChild: (parentId: string) => void;
  onMoveSibling: (
    parentId: string | null,
    index: number,
    direction: -1 | 1,
  ) => void;
  onReorderByDrop: (
    draggedId: string,
    targetSiblingId: string,
    parentId: string | null,
  ) => void;
  onReparentByDrop: (draggedId: string, targetParentId: string | null) => void;
};

function filterTreeByQuery(
  tree: readonly KnowledgeTreeNode[],
  query: string,
): KnowledgeTreeNode[] {
  if (!query) return [...tree];
  const lowered = query.toLowerCase();

  const filterNode = (node: KnowledgeTreeNode): KnowledgeTreeNode | null => {
    const matchesSelf =
      node.title.toLowerCase().includes(lowered) ||
      node.slug.toLowerCase().includes(lowered) ||
      (node.description?.toLowerCase().includes(lowered) ?? false);
    const filteredChildren = node.children
      .map(filterNode)
      .filter((child): child is KnowledgeTreeNode => child !== null);

    if (matchesSelf || filteredChildren.length > 0) {
      return { ...node, children: filteredChildren };
    }
    return null;
  };

  return tree
    .map(filterNode)
    .filter((node): node is KnowledgeTreeNode => node !== null);
}

export function KnowledgeTreeEditor({
  nodes,
  selectedId,
  onSelect,
  onAddRoot,
  onAddChild,
  onMoveSibling,
  onReorderByDrop,
  onReparentByDrop,
}: KnowledgeTreeEditorProps) {
  const [search, setSearch] = useState("");
  const [knownNodeIds, setKnownNodeIds] = useState<Set<string>>(
    () => new Set(nodes.map((node) => node.id)),
  );
  const [expandedIds, setExpandedIds] = useState<Set<string>>(
    () => new Set(nodes.map((node) => node.id)),
  );
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [rootDropActive, setRootDropActive] = useState(false);

  const unseenNodes = nodes.filter((node) => !knownNodeIds.has(node.id));
  if (unseenNodes.length > 0) {
    const nextKnown = new Set(knownNodeIds);
    const nextExpanded = new Set(expandedIds);
    for (const node of unseenNodes) {
      nextKnown.add(node.id);
      nextExpanded.add(node.id);
      if (node.parentId) nextExpanded.add(node.parentId);
    }
    setKnownNodeIds(nextKnown);
    setExpandedIds(nextExpanded);
  }

  const tree = useMemo(() => buildKnowledgeTree(nodes), [nodes]);
  const visibleTree = useMemo(
    () => filterTreeByQuery(tree, search.trim()),
    [tree, search],
  );

  const effectiveExpandedIds = useMemo(() => {
    if (!search.trim()) return expandedIds;
    return new Set(nodes.map((node) => node.id));
  }, [expandedIds, nodes, search]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  return (
    <aside
      aria-label="Knowledge tree builder"
      className="knowledge-studio__tree archive-surface"
    >
      <div className="knowledge-studio__tree-head">
        <div>
          <h3>Knowledge Tree</h3>
          <p className="achievement-admin-hint">
            {nodes.length} {nodes.length === 1 ? "branch" : "branches"}
          </p>
        </div>
        <button
          className="admin-action-button"
          onClick={onAddRoot}
          type="button"
        >
          + Add root branch
        </button>
      </div>

      <div className="knowledge-studio__tree-controls">
        <label className="achievement-admin-field">
          <span className="sr-only">Search knowledge branches</span>
          <input
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search branches…"
            type="search"
            value={search}
          />
        </label>
        <div className="knowledge-studio__tree-expand-btns">
          <button
            className="achievement-admin-text-button"
            onClick={() => setExpandedIds(new Set(nodes.map((n) => n.id)))}
            type="button"
          >
            Expand all
          </button>
          <button
            className="achievement-admin-text-button"
            onClick={() => setExpandedIds(new Set())}
            type="button"
          >
            Collapse all
          </button>
        </div>
      </div>

      {draggedId && (
        <div
          className={`knowledge-tree__root-drop${rootDropActive ? " is-active" : ""}`}
          onDragLeave={() => setRootDropActive(false)}
          onDragOver={(event) => {
            event.preventDefault();
            setRootDropActive(true);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setRootDropActive(false);
            const sourceId =
              draggedId || event.dataTransfer.getData("text/plain").trim() || null;
            if (sourceId) {
              onReparentByDrop(sourceId, null);
              setDraggedId(null);
            }
          }}
        >
          Drop here to move branch to root level
        </div>
      )}

      {visibleTree.length === 0 ? (
        <div className="knowledge-studio__empty" role="status">
          <p>
            {nodes.length === 0
              ? "No knowledge branches yet. Create a root branch to begin structuring your archive."
              : "No branches match your search."}
          </p>
        </div>
      ) : (
        <ul className="knowledge-tree__list">
          {visibleTree.map((node, index) => (
            <KnowledgeTreeNodeRow
              depth={0}
              draggedId={draggedId}
              expandedIds={effectiveExpandedIds}
              index={index}
              key={node.id}
              node={node}
              onAddChild={(parentId) => {
                setExpandedIds((prev) => new Set([...prev, parentId]));
                onAddChild(parentId);
              }}
              onDragEndNode={() => setDraggedId(null)}
              onDragStartNode={setDraggedId}
              onDropReparent={(sourceId, targetParentId) => {
                setExpandedIds((prev) => new Set([...prev, targetParentId]));
                onReparentByDrop(sourceId, targetParentId);
                setDraggedId(null);
              }}
              onDropReorder={(sourceId, targetSiblingId, parentId) => {
                onReorderByDrop(sourceId, targetSiblingId, parentId);
                setDraggedId(null);
              }}
              onMoveSibling={onMoveSibling}
              onSelect={onSelect}
              onToggleExpand={toggleExpand}
              selectedId={selectedId}
              siblingCount={visibleTree.length}
            />
          ))}
        </ul>
      )}
    </aside>
  );
}
