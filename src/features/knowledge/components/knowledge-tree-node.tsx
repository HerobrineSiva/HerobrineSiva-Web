"use client";

import { useState, type DragEvent } from "react";
import { KnowledgeIcon } from "@/features/knowledge/components/knowledge-icon";
import type { KnowledgeTreeNode } from "@/features/knowledge/types";

type KnowledgeTreeNodeRowProps = {
  node: KnowledgeTreeNode;
  depth: number;
  index: number;
  siblingCount: number;
  selectedId: string | null;
  expandedIds: ReadonlySet<string>;
  draggedId: string | null;
  onToggleExpand: (id: string) => void;
  onSelect: (id: string) => void;
  onAddChild: (parentId: string) => void;
  onMoveSibling: (parentId: string | null, index: number, direction: -1 | 1) => void;
  onDragStartNode: (id: string) => void;
  onDragEndNode: () => void;
  onDropReorder: (
    draggedNodeId: string,
    targetSiblingId: string,
    parentId: string | null,
  ) => void;
  onDropReparent: (draggedNodeId: string, targetParentId: string) => void;
};

export function KnowledgeTreeNodeRow({
  node,
  depth,
  index,
  siblingCount,
  selectedId,
  expandedIds,
  draggedId,
  onToggleExpand,
  onSelect,
  onAddChild,
  onMoveSibling,
  onDragStartNode,
  onDragEndNode,
  onDropReorder,
  onDropReparent,
}: KnowledgeTreeNodeRowProps) {
  const [dropMode, setDropMode] = useState<"none" | "into" | "before">("none");
  const hasChildren = node.children.length > 0;
  const isExpanded = expandedIds.has(node.id);
  const isSelected = selectedId === node.id;

  const handleDragStart = (event: DragEvent<HTMLDivElement>) => {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", node.id);
    onDragStartNode(node.id);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    const hasTransfer =
      Boolean(draggedId) || event.dataTransfer.types.includes("text/plain");
    if (!hasTransfer || draggedId === node.id) return;
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const offset = event.clientY - rect.top;
    setDropMode(offset < rect.height * 0.35 ? "before" : "into");
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const mode = dropMode;
    setDropMode("none");
    const sourceId =
      draggedId || event.dataTransfer.getData("text/plain").trim() || null;
    if (!sourceId || sourceId === node.id) return;
    if (mode === "before") {
      onDropReorder(sourceId, node.id, node.parentId);
    } else {
      onDropReparent(sourceId, node.id);
    }
  };

  return (
    <li className="knowledge-tree__item">
      <div
        className={`knowledge-tree__row${isSelected ? " is-selected" : ""}${
          dropMode === "into"
            ? " is-drop-into"
            : dropMode === "before"
              ? " is-drop-before"
              : ""
        }`}
        draggable
        onDragEnd={() => {
          setDropMode("none");
          onDragEndNode();
        }}
        onDragLeave={() => setDropMode("none")}
        onDragOver={handleDragOver}
        onDragStart={handleDragStart}
        onDrop={handleDrop}
        style={{ paddingLeft: `${depth * 1.15 + 0.5}rem` }}
      >
        <button
          aria-expanded={hasChildren ? isExpanded : undefined}
          aria-label={
            hasChildren
              ? `${isExpanded ? "Collapse" : "Expand"} ${node.title}`
              : `${node.title} has no child branches`
          }
          className="knowledge-tree__chevron"
          disabled={!hasChildren}
          onClick={() => onToggleExpand(node.id)}
          type="button"
        >
          {hasChildren ? (isExpanded ? "▾" : "▸") : "·"}
        </button>

        <button
          className="knowledge-tree__select"
          onClick={() => onSelect(node.id)}
          type="button"
        >
          <KnowledgeIcon className="knowledge-tree__icon" icon={node.icon} />
          <span className="knowledge-tree__title">{node.title}</span>
          <span className="knowledge-tree__badges">
            <span
              className={`knowledge-tree__pill knowledge-tree__pill--${node.publicationState}`}
            >
              {node.publicationState}
            </span>
            {node.visibility !== "public" && (
              <span className="knowledge-tree__pill knowledge-tree__pill--private">
                {node.visibility}
              </span>
            )}
          </span>
        </button>

        <div className="knowledge-tree__actions">
          <button
            aria-label={`Move ${node.title} up`}
            className="achievement-admin-text-button"
            disabled={index === 0}
            onClick={() => onMoveSibling(node.parentId, index, -1)}
            type="button"
          >
            ↑
          </button>
          <button
            aria-label={`Move ${node.title} down`}
            className="achievement-admin-text-button"
            disabled={index === siblingCount - 1}
            onClick={() => onMoveSibling(node.parentId, index, 1)}
            type="button"
          >
            ↓
          </button>
          <button
            aria-label={`Add child branch under ${node.title}`}
            className="achievement-admin-text-button"
            onClick={() => onAddChild(node.id)}
            type="button"
          >
            +
          </button>
        </div>
      </div>

      {hasChildren && isExpanded && (
        <ul className="knowledge-tree__children">
          {node.children.map((child, childIndex) => (
            <KnowledgeTreeNodeRow
              depth={depth + 1}
              draggedId={draggedId}
              expandedIds={expandedIds}
              index={childIndex}
              key={child.id}
              node={child}
              onAddChild={onAddChild}
              onDragEndNode={onDragEndNode}
              onDragStartNode={onDragStartNode}
              onDropReorder={onDropReorder}
              onDropReparent={onDropReparent}
              onMoveSibling={onMoveSibling}
              onSelect={onSelect}
              onToggleExpand={onToggleExpand}
              selectedId={selectedId}
              siblingCount={node.children.length}
            />
          ))}
        </ul>
      )}
    </li>
  );
}
