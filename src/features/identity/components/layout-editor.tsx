"use client";

import { useState, type DragEvent } from "react";
import {
  createDefaultSectionLayout,
  profileAlignments,
  profileColumnSpans,
  profileSectionLabels,
  type ProfileAlignment,
  type ProfileColumnSpan,
  type ProfileSectionId,
  type ProfileSectionLayout,
} from "@/features/identity/config";

type LayoutEditorProps = {
  viewport: "desktop" | "mobile";
  sections: readonly ProfileSectionLayout[];
  selectedSectionId: ProfileSectionId;
  onChangeViewport: (viewport: "desktop" | "mobile") => void;
  onSelectSection: (id: ProfileSectionId) => void;
  onChangeSections: (nextSections: ProfileSectionLayout[]) => void;
};

export function LayoutEditor({
  viewport,
  sections,
  selectedSectionId,
  onChangeViewport,
  onSelectSection,
  onChangeSections,
}: LayoutEditorProps) {
  const [draggedId, setDraggedId] = useState<ProfileSectionId | null>(null);
  const [dragOverId, setDragOverId] = useState<ProfileSectionId | null>(null);

  const selectedSection =
    sections.find((item) => item.id === selectedSectionId) ?? sections[0];

  const moveSection = (fromIndex: number, toIndex: number) => {
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= sections.length ||
      toIndex >= sections.length ||
      fromIndex === toIndex
    ) {
      return;
    }
    const copy = [...sections];
    const [moved] = copy.splice(fromIndex, 1);
    if (!moved) return;
    copy.splice(toIndex, 0, moved);
    onChangeSections(copy);
  };

  const updateSection = (
    id: ProfileSectionId,
    patch: Partial<ProfileSectionLayout>,
  ) => {
    onChangeSections(
      sections.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };

  const resetSection = (id: ProfileSectionId) => {
    const defaults = createDefaultSectionLayout(id, viewport);
    onChangeSections(
      sections.map((item) => (item.id === id ? defaults : item)),
    );
  };

  const handleDragStart = (
    event: DragEvent<HTMLLIElement>,
    id: ProfileSectionId,
  ) => {
    setDraggedId(id);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", id);
  };

  const handleDrop = (
    event: DragEvent<HTMLLIElement>,
    targetId: ProfileSectionId,
  ) => {
    event.preventDefault();
    const sourceId =
      draggedId ?? (event.dataTransfer.getData("text/plain") as ProfileSectionId);
    setDraggedId(null);
    setDragOverId(null);
    if (!sourceId || sourceId === targetId) return;

    const fromIndex = sections.findIndex((item) => item.id === sourceId);
    const toIndex = sections.findIndex((item) => item.id === targetId);
    moveSection(fromIndex, toIndex);
  };

  return (
    <div className="identity-studio__panel-group">
      <div className="identity-studio__subcard archive-surface">
        <div className="identity-studio__layout-header">
          <div>
            <h3>Section order &amp; positioning</h3>
            <p className="achievement-admin-hint">
              Drag sections to reorder, or use the keyboard Move Up / Down buttons.
            </p>
          </div>
          <div className="identity-studio__segmented" role="group" aria-label="Layout viewport">
            <button
              aria-pressed={viewport === "desktop"}
              className={viewport === "desktop" ? "is-active" : undefined}
              onClick={() => onChangeViewport("desktop")}
              type="button"
            >
              Desktop layout
            </button>
            <button
              aria-pressed={viewport === "mobile"}
              className={viewport === "mobile" ? "is-active" : undefined}
              onClick={() => onChangeViewport("mobile")}
              type="button"
            >
              Mobile layout
            </button>
          </div>
        </div>

        <ul className="identity-studio__section-list">
          {sections.map((section, index) => {
            const isSelected = section.id === selectedSection?.id;
            const isDragOver = dragOverId === section.id;

            return (
              <li
                className={`identity-studio__section-item${isSelected ? " is-selected" : ""}${isDragOver ? " is-drag-over" : ""}`}
                draggable
                key={section.id}
                onDragEnd={() => {
                  setDraggedId(null);
                  setDragOverId(null);
                }}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragOverId(section.id);
                }}
                onDragStart={(event) => handleDragStart(event, section.id)}
                onDrop={(event) => handleDrop(event, section.id)}
              >
                <button
                  className="identity-studio__section-select"
                  onClick={() => onSelectSection(section.id)}
                  type="button"
                >
                  <span className="identity-studio__drag-handle" aria-hidden="true">
                    ⋮⋮
                  </span>
                  <span>
                    <strong>{profileSectionLabels[section.id]}</strong>
                    <small>
                      {section.visible ? "Visible" : "Hidden"} ·{" "}
                      {viewport === "desktop"
                        ? section.columnSpan === "half"
                          ? "Half width"
                          : "Full width"
                        : "Stacked"}{" "}
                      · {section.alignment}
                    </small>
                  </span>
                </button>

                <div className="identity-studio__section-controls">
                  <button
                    aria-label={`Move ${profileSectionLabels[section.id]} up`}
                    className="achievement-admin-text-button"
                    disabled={index === 0}
                    onClick={() => moveSection(index, index - 1)}
                    type="button"
                  >
                    ↑
                  </button>
                  <button
                    aria-label={`Move ${profileSectionLabels[section.id]} down`}
                    className="achievement-admin-text-button"
                    disabled={index === sections.length - 1}
                    onClick={() => moveSection(index, index + 1)}
                    type="button"
                  >
                    ↓
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {selectedSection && (
        <div className="identity-studio__subcard archive-surface">
          <div className="identity-studio__layout-header">
            <h3>Selected: {profileSectionLabels[selectedSection.id]}</h3>
            <button
              className="achievement-admin-text-button"
              onClick={() => resetSection(selectedSection.id)}
              type="button"
            >
              Reset element
            </button>
          </div>

          <div className="identity-studio__field-grid">
            <label className="achievement-admin-field identity-studio__visibility-toggle">
              <span>
                Show {profileSectionLabels[selectedSection.id]} on {viewport}
              </span>
              <input
                aria-label={`Show ${profileSectionLabels[selectedSection.id]} section on ${viewport}`}
                checked={selectedSection.visible}
                onChange={(event) =>
                  updateSection(selectedSection.id, {
                    visible: event.target.checked,
                  })
                }
                role="switch"
                type="checkbox"
              />
            </label>

            {viewport === "desktop" && (
              <label className="achievement-admin-field">
                <span>Desktop width</span>
                <select
                  onChange={(event) =>
                    updateSection(selectedSection.id, {
                      columnSpan: event.target.value as ProfileColumnSpan,
                    })
                  }
                  value={selectedSection.columnSpan}
                >
                  {profileColumnSpans.map((span) => (
                    <option key={span} value={span}>
                      {span === "full" ? "Full row" : "Half row (2-column grid)"}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="achievement-admin-field">
              <span>Alignment</span>
              <select
                onChange={(event) =>
                  updateSection(selectedSection.id, {
                    alignment: event.target.value as ProfileAlignment,
                  })
                }
                value={selectedSection.alignment}
              >
                {profileAlignments.map((alignment) => (
                  <option key={alignment} value={alignment}>
                    {alignment[0]!.toUpperCase() + alignment.slice(1)}
                  </option>
                ))}
              </select>
            </label>

            <label className="achievement-admin-field">
              <span>Top spacing ({selectedSection.spacingPx}px)</span>
              <input
                max={48}
                min={0}
                onChange={(event) =>
                  updateSection(selectedSection.id, {
                    spacingPx: Number(event.target.value),
                  })
                }
                type="range"
                value={selectedSection.spacingPx}
              />
            </label>

            <label className="achievement-admin-field">
              <span>Max width ({selectedSection.maxWidthPct}%)</span>
              <input
                max={100}
                min={50}
                step={5}
                onChange={(event) =>
                  updateSection(selectedSection.id, {
                    maxWidthPct: Number(event.target.value),
                  })
                }
                type="range"
                value={selectedSection.maxWidthPct}
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
