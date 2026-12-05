"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { KnowledgeNodeEditor } from "@/features/knowledge/components/knowledge-node-editor";
import { KnowledgeTreeEditor } from "@/features/knowledge/components/knowledge-tree-editor";
import {
  deleteKnowledgeNodeAction,
  moveKnowledgeNodeAction,
  reorderKnowledgeSiblingsAction,
  saveKnowledgeNodeAction,
  setKnowledgePublicationAction,
} from "@/features/knowledge/server/actions";
import type { AdminKnowledgeData } from "@/features/knowledge/server/admin-repository";
import { buildKnowledgeTree, wouldCreateCycle } from "@/features/knowledge/tree-utils";
import type { KnowledgeNoteSaveInput } from "@/features/knowledge/types";

function flattenSiblings(
  nodes: AdminKnowledgeData & { status: "ready" },
  parentId: string | null,
) {
  const tree = buildKnowledgeTree(nodes.nodes);
  if (!parentId) return tree;
  const find = (items: typeof tree): typeof tree => {
    for (const item of items) {
      if (item.id === parentId) return item.children;
      const nested = find(item.children);
      if (nested.length > 0 || item.children.some((c) => c.id === parentId)) {
        return nested;
      }
    }
    return [];
  };
  return find(tree);
}

export function KnowledgeStudio({ data }: { data: AdminKnowledgeData }) {
  const router = useRouter();
  const [busy, startAction] = useTransition();
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    data.status === "ready" && data.nodes[0] ? data.nodes[0].id : null,
  );
  const [creatingMode, setCreatingMode] = useState<boolean>(() =>
    data.status === "ready" ? data.nodes.length === 0 : false,
  );
  const [draftParentId, setDraftParentId] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [feedback, setFeedback] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const selectedNode = useMemo(() => {
    if (data.status !== "ready" || creatingMode || !selectedId) return null;
    return data.nodes.find((node) => node.id === selectedId) ?? null;
  }, [creatingMode, data, selectedId]);

  if (data.status !== "ready") {
    const message =
      data.status === "migration_missing"
        ? "Knowledge Archive database migration is not installed yet. Apply the Knowledge Archive migration before managing branches."
        : data.status === "unavailable"
          ? "The authenticated Supabase database is unavailable."
          : "Knowledge branches could not be loaded.";

    return (
      <section aria-labelledby="knowledge-studio-title" className="admin-panel">
        <header className="admin-panel__heading">
          <p className="page-eyebrow">MODULE / KNOWLEDGE STUDIO</p>
          <h2 id="knowledge-studio-title">Knowledge Studio</h2>
        </header>
        <p className="socials-admin__unavailable" role="alert">
          {message}
        </p>
      </section>
    );
  }

  const handleSave = async (input: KnowledgeNoteSaveInput) => {
    setFieldErrors({});
    setFeedback(null);
    startAction(async () => {
      const result = await saveKnowledgeNodeAction(input);
      if (result.status === "success") {
        setFeedback({ kind: "success", text: result.message });
        setCreatingMode(false);
        if (result.nodeId) setSelectedId(result.nodeId);
        setRevision((r) => r + 1);
        router.refresh();
      } else {
        setFieldErrors(
          result.status === "invalid" ? (result.fieldErrors ?? {}) : {},
        );
        setFeedback({ kind: "error", text: result.message });
      }
    });
  };

  const handlePublish = async (nodeId: string) => {
    setFieldErrors({});
    setFeedback(null);
    startAction(async () => {
      const result = await setKnowledgePublicationAction(
        nodeId,
        "published",
        "public",
      );
      setFeedback({
        kind: result.status === "success" ? "success" : "error",
        text: result.message,
      });
      if (result.status === "success") {
        setRevision((r) => r + 1);
        router.refresh();
      }
    });
  };

  const handleUnpublish = async (nodeId: string) => {
    setFieldErrors({});
    setFeedback(null);
    startAction(async () => {
      const result = await setKnowledgePublicationAction(nodeId, "draft");
      setFeedback({
        kind: result.status === "success" ? "success" : "error",
        text: result.message,
      });
      if (result.status === "success") {
        setRevision((r) => r + 1);
        router.refresh();
      }
    });
  };

  const handleDelete = async (nodeId: string, code: string) => {
    setFieldErrors({});
    setFeedback(null);
    const result = await deleteKnowledgeNodeAction(nodeId, code);
    if (result.status === "success") {
      setFeedback({ kind: "success", text: result.message });
      const remaining = data.nodes.filter((n) => n.id !== nodeId);
      setSelectedId(remaining[0]?.id ?? null);
      setCreatingMode(remaining.length === 0);
      setRevision((r) => r + 1);
      router.refresh();
      return { success: true, message: result.message };
    }
    setFeedback({ kind: "error", text: result.message });
    return { success: false, message: result.message };
  };

  const handleMoveSibling = (
    parentId: string | null,
    index: number,
    direction: -1 | 1,
  ) => {
    const siblings = flattenSiblings(data, parentId);
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= siblings.length) return;
    const orderedIds = siblings.map((s) => s.id);
    const [moved] = orderedIds.splice(index, 1);
    if (!moved) return;
    orderedIds.splice(targetIndex, 0, moved);

    setFeedback(null);
    startAction(async () => {
      const result = await reorderKnowledgeSiblingsAction(parentId, orderedIds);
      setFeedback({
        kind: result.status === "success" ? "success" : "error",
        text: result.message,
      });
      if (result.status === "success") {
        router.refresh();
      }
    });
  };

  const handleReorderByDrop = (
    draggedId: string,
    targetSiblingId: string,
    targetParentId: string | null,
  ) => {
    if (wouldCreateCycle(data.nodes, draggedId, targetParentId)) {
      setFeedback({
        kind: "error",
        text: "Cannot move a branch inside itself or one of its descendants.",
      });
      return;
    }

    const siblings = flattenSiblings(data, targetParentId)
      .map((s) => s.id)
      .filter((id) => id !== draggedId);
    const targetIdx = siblings.indexOf(targetSiblingId);
    if (targetIdx < 0) return;
    siblings.splice(targetIdx, 0, draggedId);

    const draggedNode = data.nodes.find((n) => n.id === draggedId);
    const sameParent = (draggedNode?.parentId ?? null) === targetParentId;

    setFeedback(null);
    startAction(async () => {
      const result = sameParent
        ? await reorderKnowledgeSiblingsAction(targetParentId, siblings)
        : await moveKnowledgeNodeAction(draggedId, targetParentId, siblings);
      setFeedback({
        kind: result.status === "success" ? "success" : "error",
        text: result.message,
      });
      if (result.status === "success") {
        setRevision((r) => r + 1);
        router.refresh();
      }
    });
  };

  const handleReparentByDrop = (
    draggedId: string,
    targetParentId: string | null,
  ) => {
    if (wouldCreateCycle(data.nodes, draggedId, targetParentId)) {
      setFeedback({
        kind: "error",
        text: "Cannot move a branch inside itself or one of its descendants.",
      });
      return;
    }

    setFeedback(null);
    startAction(async () => {
      const result = await moveKnowledgeNodeAction(draggedId, targetParentId);
      setFeedback({
        kind: result.status === "success" ? "success" : "error",
        text: result.message,
      });
      if (result.status === "success") {
        setRevision((r) => r + 1);
        router.refresh();
      }
    });
  };

  return (
    <section
      aria-labelledby="knowledge-studio-title"
      className="admin-panel knowledge-studio"
    >
      <header className="admin-panel__heading">
        <p className="page-eyebrow">MODULE / KNOWLEDGE STUDIO</p>
        <h2 id="knowledge-studio-title">Hierarchical Knowledge Studio</h2>
        <p className="socials-admin__intro">
          Organize branches, nested notes, descriptions, and external references.
          Branches appear on <code>/knowledge</code> only when published with all
          ancestors also public and published.
        </p>
      </header>

      {feedback && (
        <p
          className={
            feedback.kind === "error"
              ? "achievement-admin-error"
              : "achievement-admin-feedback"
          }
          role={feedback.kind === "error" ? "alert" : "status"}
        >
          {feedback.text}
        </p>
      )}

      <div className="knowledge-studio__workspace">
        <KnowledgeTreeEditor
          nodes={data.nodes}
          onAddChild={(parentId) => {
            setFieldErrors({});
            setFeedback(null);
            setDraftParentId(parentId);
            setSelectedId(null);
            setCreatingMode(true);
            setRevision((r) => r + 1);
          }}
          onAddRoot={() => {
            setFieldErrors({});
            setFeedback(null);
            setDraftParentId(null);
            setSelectedId(null);
            setCreatingMode(true);
            setRevision((r) => r + 1);
          }}
          onMoveSibling={handleMoveSibling}
          onReorderByDrop={handleReorderByDrop}
          onReparentByDrop={handleReparentByDrop}
          onSelect={(id) => {
            setFieldErrors({});
            setFeedback(null);
            setCreatingMode(false);
            setSelectedId(id);
            setRevision((r) => r + 1);
          }}
          selectedId={creatingMode ? null : selectedId}
        />

        <KnowledgeNodeEditor
          allNodes={data.nodes}
          busy={busy}
          draftParentId={draftParentId}
          fieldErrors={fieldErrors}
          key={`${creatingMode ? "new" : selectedNode?.id ?? "none"}-${draftParentId ?? "root"}-${revision}`}
          onCancelNew={() => {
            setCreatingMode(false);
            setSelectedId(data.nodes[0]?.id ?? null);
          }}
          onDelete={handleDelete}
          onPublish={handlePublish}
          onSave={handleSave}
          onUnpublish={handleUnpublish}
          selectedNode={selectedNode}
        />
      </div>
    </section>
  );
}
