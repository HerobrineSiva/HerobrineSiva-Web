"use client";

import { useMemo, useState, type FormEvent } from "react";
import { FreshMfaConfirmation } from "@/features/auth/components/fresh-mfa-confirmation";
import { KnowledgeIcon } from "@/features/knowledge/components/knowledge-icon";
import { KnowledgeReferenceEditor } from "@/features/knowledge/components/knowledge-reference-editor";
import { slugifyKnowledgeTitle } from "@/features/knowledge/server/validation";
import { getDescendantIds } from "@/features/knowledge/tree-utils";
import {
  knowledgeIconIds,
  knowledgePublicationStates,
  knowledgeVisibilities,
  type KnowledgeIconId,
  type KnowledgeNoteRecord,
  type KnowledgeNoteSaveInput,
  type KnowledgePublicationState,
  type KnowledgeVisibility,
} from "@/features/knowledge/types";

type KnowledgeNodeEditorProps = {
  allNodes: readonly KnowledgeNoteRecord[];
  selectedNode: KnowledgeNoteRecord | null;
  draftParentId: string | null;
  busy: boolean;
  fieldErrors: Record<string, string>;
  onSave: (input: KnowledgeNoteSaveInput) => Promise<void>;
  onPublish: (nodeId: string) => Promise<void>;
  onUnpublish: (nodeId: string) => Promise<void>;
  onDelete: (nodeId: string, code: string) => Promise<{ success: boolean; message: string }>;
  onCancelNew: () => void;
};

type EditorDraft = {
  id?: string;
  parentId: string | null;
  title: string;
  slug: string;
  slugManuallyEdited: boolean;
  description: string;
  icon: KnowledgeIconId | null;
  body: string;
  visibility: KnowledgeVisibility;
  publicationState: KnowledgePublicationState;
  sortOrder: number;
  references: KnowledgeNoteSaveInput["references"];
};

function createDraftFromNode(
  selectedNode: KnowledgeNoteRecord | null,
  draftParentId: string | null,
  siblingCount: number,
): EditorDraft {
  if (!selectedNode) {
    return {
      parentId: draftParentId,
      title: "",
      slug: "",
      slugManuallyEdited: false,
      description: "",
      icon: "folder",
      body: "",
      visibility: "private",
      publicationState: "draft",
      sortOrder: siblingCount,
      references: [],
    };
  }

  return {
    id: selectedNode.id,
    parentId: selectedNode.parentId,
    title: selectedNode.title,
    slug: selectedNode.slug,
    slugManuallyEdited: true,
    description: selectedNode.description ?? "",
    icon: selectedNode.icon,
    body: selectedNode.body,
    visibility: selectedNode.visibility,
    publicationState: selectedNode.publicationState,
    sortOrder: selectedNode.sortOrder,
    references: selectedNode.references.map((ref) => ({
      id: ref.id,
      title: ref.title,
      url: ref.url,
      resourceType: ref.resourceType,
      sortOrder: ref.sortOrder,
    })),
  };
}

export function KnowledgeNodeEditor({
  allNodes,
  selectedNode,
  draftParentId,
  busy,
  fieldErrors,
  onSave,
  onPublish,
  onUnpublish,
  onDelete,
  onCancelNew,
}: KnowledgeNodeEditorProps) {
  const initialSiblingCount = allNodes.filter(
    (n) => n.parentId === (selectedNode ? selectedNode.parentId : draftParentId),
  ).length;

  const [draft, setDraft] = useState<EditorDraft>(() =>
    createDraftFromNode(selectedNode, draftParentId, initialSiblingCount),
  );
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const forbiddenParentIds = useMemo(() => {
    if (!selectedNode) return new Set<string>();
    const descendants = getDescendantIds(allNodes, selectedNode.id);
    descendants.add(selectedNode.id);
    return descendants;
  }, [allNodes, selectedNode]);

  const hasChildren = useMemo(
    () =>
      selectedNode
        ? allNodes.some((node) => node.parentId === selectedNode.id)
        : false,
    [allNodes, selectedNode],
  );

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await onSave({
      ...(draft.id ? { id: draft.id } : {}),
      parentId: draft.parentId,
      slug: draft.slug,
      title: draft.title,
      description: draft.description || null,
      icon: draft.icon,
      body: draft.body,
      visibility: draft.visibility,
      publicationState: draft.publicationState,
      sortOrder: draft.sortOrder,
      references: draft.references,
    });
  };

  return (
    <form className="knowledge-studio__editor archive-surface" onSubmit={handleSubmit}>
      <header className="knowledge-studio__editor-header">
        <div>
          <p className="page-eyebrow">
            {selectedNode ? "EDIT BRANCH" : "NEW KNOWLEDGE BRANCH"}
          </p>
          <h3>{selectedNode ? selectedNode.title : "Create branch"}</h3>
        </div>
        {!selectedNode && (
          <button
            className="achievement-admin-text-button"
            onClick={onCancelNew}
            type="button"
          >
            Cancel
          </button>
        )}
      </header>

      <fieldset className="knowledge-studio__fieldset">
        <legend>Basic details</legend>

        <div className="knowledge-studio__field-grid">
          <label className="achievement-admin-field">
            <span>Branch name</span>
            <input
              aria-invalid={Boolean(fieldErrors.title)}
              maxLength={160}
              onChange={(event) => {
                const title = event.target.value;
                setDraft((prev) => ({
                  ...prev,
                  title,
                  slug: prev.slugManuallyEdited
                    ? prev.slug
                    : slugifyKnowledgeTitle(title),
                }));
              }}
              placeholder="e.g. Distributed Systems"
              required
              type="text"
              value={draft.title}
            />
            {fieldErrors.title && (
              <span className="achievement-admin-error">{fieldErrors.title}</span>
            )}
          </label>

          <label className="achievement-admin-field">
            <span>Slug</span>
            <input
              aria-invalid={Boolean(fieldErrors.slug)}
              maxLength={120}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  slug: event.target.value,
                  slugManuallyEdited: true,
                }))
              }
              placeholder="distributed-systems"
              required
              type="text"
              value={draft.slug}
            />
            {fieldErrors.slug && (
              <span className="achievement-admin-error">{fieldErrors.slug}</span>
            )}
          </label>

          <label className="achievement-admin-field">
            <span>Parent branch</span>
            <select
              aria-invalid={Boolean(fieldErrors.parentId)}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  parentId: event.target.value || null,
                }))
              }
              value={draft.parentId ?? ""}
            >
              <option value="">Root level (no parent)</option>
              {allNodes.map((node) => (
                <option
                  disabled={forbiddenParentIds.has(node.id)}
                  key={node.id}
                  value={node.id}
                >
                  {node.title} ({node.slug})
                </option>
              ))}
            </select>
            {fieldErrors.parentId && (
              <span className="achievement-admin-error">
                {fieldErrors.parentId}
              </span>
            )}
          </label>

          <label className="achievement-admin-field">
            <span>Icon</span>
            <div className="knowledge-studio__icon-select">
              <KnowledgeIcon
                className="knowledge-studio__icon-preview"
                icon={draft.icon}
              />
              <select
                onChange={(event) =>
                  setDraft((prev) => ({
                    ...prev,
                    icon: (event.target.value || null) as KnowledgeIconId | null,
                  }))
                }
                value={draft.icon ?? ""}
              >
                <option value="">Default</option>
                {knowledgeIconIds.map((iconId) => (
                  <option key={iconId} value={iconId}>
                    {iconId[0]!.toUpperCase() + iconId.slice(1)}
                  </option>
                ))}
              </select>
            </div>
          </label>
        </div>

        <label className="achievement-admin-field">
          <span>Branch description</span>
          <textarea
            aria-invalid={Boolean(fieldErrors.description)}
            maxLength={400}
            onChange={(event) =>
              setDraft((prev) => ({ ...prev, description: event.target.value }))
            }
            placeholder="Concise summary shown in the knowledge tree and header."
            rows={2}
            value={draft.description}
          />
          {fieldErrors.description && (
            <span className="achievement-admin-error">
              {fieldErrors.description}
            </span>
          )}
        </label>

        <label className="achievement-admin-field">
          <span>Detailed content</span>
          <textarea
            aria-invalid={Boolean(fieldErrors.body)}
            maxLength={20000}
            onChange={(event) =>
              setDraft((prev) => ({ ...prev, body: event.target.value }))
            }
            placeholder="Document concepts, mental models, lessons, and architecture notes."
            rows={8}
            value={draft.body}
          />
          {fieldErrors.body && (
            <span className="achievement-admin-error">{fieldErrors.body}</span>
          )}
        </label>
      </fieldset>

      <KnowledgeReferenceEditor
        fieldErrors={fieldErrors}
        onChange={(references) => setDraft((prev) => ({ ...prev, references }))}
        references={draft.references}
      />

      <fieldset className="knowledge-studio__fieldset">
        <legend>Visibility &amp; publication</legend>
        <div className="knowledge-studio__field-grid">
          <label className="achievement-admin-field">
            <span>Visibility</span>
            <select
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  visibility: event.target.value as KnowledgeVisibility,
                }))
              }
              value={draft.visibility}
            >
              {knowledgeVisibilities.map((vis) => (
                <option key={vis} value={vis}>
                  {vis[0]!.toUpperCase() + vis.slice(1)}
                </option>
              ))}
            </select>
          </label>

          <label className="achievement-admin-field">
            <span>Publication state</span>
            <select
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  publicationState: event.target.value as KnowledgePublicationState,
                }))
              }
              value={draft.publicationState}
            >
              {knowledgePublicationStates.map((state) => (
                <option key={state} value={state}>
                  {state[0]!.toUpperCase() + state.slice(1)}
                </option>
              ))}
            </select>
          </label>

          <label className="achievement-admin-field">
            <span>Sort order</span>
            <input
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  sortOrder: Number.parseInt(event.target.value || "0", 10) || 0,
                }))
              }
              type="number"
              value={draft.sortOrder}
            />
          </label>
        </div>
        <p className="achievement-admin-hint">
          A branch is visible on `/knowledge` only when both its own status and every
          ancestor branch are <strong>Public</strong> and <strong>Published</strong>.
        </p>
      </fieldset>

      <div className="knowledge-studio__editor-actions">
        <button className="admin-action-button" disabled={busy} type="submit">
          {busy
            ? "Saving…"
            : draft.publicationState === "draft"
              ? "Save draft"
              : "Save branch"}
        </button>

        {selectedNode && (
          <>
            {selectedNode.publicationState !== "published" ||
            selectedNode.visibility !== "public" ? (
              <button
                className="admin-action-button admin-action-button--ghost"
                disabled={busy}
                onClick={() => onPublish(selectedNode.id)}
                type="button"
              >
                Publish
              </button>
            ) : (
              <button
                className="admin-action-button admin-action-button--ghost"
                disabled={busy}
                onClick={() => onUnpublish(selectedNode.id)}
                type="button"
              >
                Unpublish
              </button>
            )}

            <button
              className="socials-admin__delete"
              disabled={busy || hasChildren}
              onClick={() => setConfirmingDelete(true)}
              title={
                hasChildren
                  ? "Move or delete child branches before deleting this branch."
                  : "Delete branch"
              }
              type="button"
            >
              Delete branch
            </button>
          </>
        )}
      </div>

      {hasChildren && selectedNode && (
        <p className="achievement-admin-hint">
          Safe deletion: this branch has child branches, so deletion is disabled until
          its children are moved or removed.
        </p>
      )}

      {confirmingDelete && selectedNode && (
        <FreshMfaConfirmation
          description={`Permanently deletes “${selectedNode.title}” and its external references.`}
          onCancel={() => setConfirmingDelete(false)}
          onConfirm={(code) => onDelete(selectedNode.id, code)}
          operation={`Delete knowledge branch "${selectedNode.title}"`}
        />
      )}
    </form>
  );
}
