"use client";

import {
  knowledgeResourceTypes,
  type KnowledgeReferenceInput,
  type KnowledgeResourceType,
} from "@/features/knowledge/types";

type KnowledgeReferenceEditorProps = {
  references: readonly KnowledgeReferenceInput[];
  fieldErrors: Record<string, string>;
  onChange: (next: KnowledgeReferenceInput[]) => void;
};

export function KnowledgeReferenceEditor({
  references,
  fieldErrors,
  onChange,
}: KnowledgeReferenceEditorProps) {
  const addReference = () => {
    onChange([
      ...references,
      {
        title: "",
        url: "",
        resourceType: "article",
        sortOrder: references.length,
      },
    ]);
  };

  const updateAt = (index: number, patch: Partial<KnowledgeReferenceInput>) => {
    onChange(
      references.map((ref, idx) => (idx === index ? { ...ref, ...patch } : ref)),
    );
  };

  const moveAt = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= references.length) return;
    const copy = [...references];
    const [moved] = copy.splice(fromIndex, 1);
    if (!moved) return;
    copy.splice(toIndex, 0, moved);
    onChange(copy.map((ref, idx) => ({ ...ref, sortOrder: idx })));
  };

  const removeAt = (index: number) => {
    onChange(
      references
        .filter((_, idx) => idx !== index)
        .map((ref, idx) => ({ ...ref, sortOrder: idx })),
    );
  };

  return (
    <fieldset className="knowledge-studio__fieldset">
      <div className="knowledge-studio__section-head">
        <legend>External references</legend>
        <button
          className="achievement-admin-text-button"
          onClick={addReference}
          type="button"
        >
          + Add reference
        </button>
      </div>

      {fieldErrors.references && (
        <p className="achievement-admin-error" role="alert">
          {fieldErrors.references}
        </p>
      )}

      {references.length === 0 ? (
        <p className="achievement-admin-hint">
          No external references attached yet. Add documentation, articles, videos,
          or repositories.
        </p>
      ) : (
        <ul className="knowledge-studio__ref-list">
          {references.map((ref, index) => {
            const titleError = fieldErrors[`references.${index}.title`];
            const urlError = fieldErrors[`references.${index}.url`];

            return (
              <li className="knowledge-studio__ref-item" key={ref.id ?? `new-${index}`}>
                <div className="knowledge-studio__ref-grid">
                  <label className="achievement-admin-field">
                    <span>Reference title</span>
                    <input
                      aria-invalid={Boolean(titleError)}
                      maxLength={160}
                      onChange={(event) =>
                        updateAt(index, { title: event.target.value })
                      }
                      placeholder="e.g. Official PostgreSQL RLS Docs"
                      type="text"
                      value={ref.title}
                    />
                    {titleError && (
                      <span className="achievement-admin-error">{titleError}</span>
                    )}
                  </label>

                  <label className="achievement-admin-field">
                    <span>URL</span>
                    <input
                      aria-invalid={Boolean(urlError)}
                      maxLength={2048}
                      onChange={(event) =>
                        updateAt(index, { url: event.target.value })
                      }
                      placeholder="https://example.com/resource"
                      type="url"
                      value={ref.url}
                    />
                    {urlError && (
                      <span className="achievement-admin-error">{urlError}</span>
                    )}
                  </label>

                  <label className="achievement-admin-field">
                    <span>Resource type</span>
                    <select
                      onChange={(event) =>
                        updateAt(index, {
                          resourceType: event.target.value as KnowledgeResourceType,
                        })
                      }
                      value={ref.resourceType}
                    >
                      {knowledgeResourceTypes.map((type) => (
                        <option key={type} value={type}>
                          {type[0]!.toUpperCase() + type.slice(1)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="knowledge-studio__ref-actions">
                  <button
                    aria-label={`Move reference ${index + 1} up`}
                    className="achievement-admin-text-button"
                    disabled={index === 0}
                    onClick={() => moveAt(index, index - 1)}
                    type="button"
                  >
                    ↑
                  </button>
                  <button
                    aria-label={`Move reference ${index + 1} down`}
                    className="achievement-admin-text-button"
                    disabled={index === references.length - 1}
                    onClick={() => moveAt(index, index + 1)}
                    type="button"
                  >
                    ↓
                  </button>
                  <button
                    aria-label={`Remove reference ${index + 1}`}
                    className="socials-admin__delete"
                    onClick={() => removeAt(index)}
                    type="button"
                  >
                    Remove
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </fieldset>
  );
}
