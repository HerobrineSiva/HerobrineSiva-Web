"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";

import type {
  SkillAdminData,
  SkillAdminOption,
  SkillAdminRecord,
} from "@/features/skills/server/admin-repository";
import {
  saveSkillAction,
  type SkillActionState,
} from "@/features/skills/server/actions";
import {
  skillCategorySuggestions,
  skillFormDefaults,
  skillImportances,
  skillLevels,
  skillPublicationStates,
  skillVerificationStates,
  skillVisibilityStates,
  type SkillRelationshipInput,
} from "@/features/skills/server/validation";
import { filterAndSortSkills } from "@/features/skills/components/skill-admin-filters";
import { FreshMfaConfirmation } from "@/features/auth/components/fresh-mfa-confirmation";

const initialActionState: SkillActionState = { status: "idle" };

function displayValue(value: string) {
  return value.replaceAll("_", " ");
}

function RelationChoices({
  label,
  name,
  options,
  selected,
}: {
  label: string;
  name: "achievement_ids" | "project_ids" | "mission_ids" | "knowledge_note_ids";
  options: readonly SkillAdminOption[];
  selected: readonly string[];
}) {
  return (
    <fieldset className="achievement-admin-relations">
      <legend>{label}</legend>
      {options.length === 0 ? (
        <p className="achievement-admin-hint">No records are available to connect yet.</p>
      ) : (
        <div className="achievement-admin-relations__options">
          {options.map((option) => (
            <label key={option.id}>
              <input
                defaultChecked={selected.includes(option.id)}
                name={name}
                type="checkbox"
                value={option.id}
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}

function SkillRelationshipEditor({
  options,
  record,
  relations,
}: {
  options: readonly SkillAdminRecord[];
  record?: SkillAdminRecord;
  relations: readonly SkillRelationshipInput[];
}) {
  const [rows, setRows] = useState(() =>
    relations.map((relation, index) => ({ ...relation, key: `saved-${index}` })),
  );
  const [nextKey, setNextKey] = useState(relations.length);
  const choices = options.filter((option) => option.id !== record?.id);
  const relationshipTypes = [
    ...new Set(
      options.flatMap((skill) =>
        skill.skill_relationships.map((relation) => relation.relationship_type),
      ),
    ),
  ];

  return (
    <fieldset className="achievement-admin-relations skill-admin-relationship-editor">
      <legend>Related skills</legend>
      <p className="achievement-admin-hint">
        Relationship type is free text in the current schema. Existing values are suggestions.
      </p>
      {choices.length === 0 ? (
        <p className="achievement-admin-hint">Create another skill before adding a skill relationship.</p>
      ) : (
        <div className="skill-admin-relationship-list">
          {rows.map((row) => (
            <div className="skill-admin-relationship-row" key={row.key}>
              <label className="achievement-admin-field">
                <span>Related skill</span>
                <select
                  aria-label="Related skill"
                  onChange={(event) => {
                    const relatedSkillId = event.currentTarget.value;
                    setRows((current) =>
                      current.map((item) =>
                        item.key === row.key
                          ? { ...item, related_skill_id: relatedSkillId }
                          : item,
                      ),
                    );
                  }}
                  value={row.related_skill_id}
                >
                  <option value="">Choose a skill</option>
                  {choices.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="achievement-admin-field">
                <span>Relationship type</span>
                <input
                  list="skill-relationship-type-suggestions"
                  maxLength={120}
                  onChange={(event) => {
                    const relationshipType = event.currentTarget.value;
                    setRows((current) =>
                      current.map((item) =>
                        item.key === row.key
                          ? { ...item, relationship_type: relationshipType }
                          : item,
                      ),
                    );
                  }}
                  value={row.relationship_type}
                />
              </label>
              <button
                className="achievement-admin-text-button"
                onClick={() =>
                  setRows((current) => current.filter((item) => item.key !== row.key))
                }
                type="button"
              >
                Remove relationship
              </button>
              {(row.related_skill_id || row.relationship_type.trim()) && (
                <input
                  name="skill_relationships"
                  type="hidden"
                  value={JSON.stringify({
                    related_skill_id: row.related_skill_id,
                    relationship_type: row.relationship_type,
                  })}
                />
              )}
            </div>
          ))}
        </div>
      )}
      <datalist id="skill-relationship-type-suggestions">
        {relationshipTypes.map((type) => (
          <option key={type} value={type} />
        ))}
      </datalist>
      {choices.length > 0 && (
        <button
          className="admin-action-button admin-action-button--ghost"
          onClick={() => {
            setRows((current) => [
              ...current,
              {
                key: `new-${nextKey}`,
                related_skill_id: "",
                relationship_type: "",
              },
            ]);
            setNextKey((current) => current + 1);
          }}
          type="button"
        >
          Add skill relationship
        </button>
      )}
    </fieldset>
  );
}

function SkillEditor({
  data,
  record,
  onCancel,
}: {
  data: Extract<SkillAdminData, { status: "ready" }>;
  record?: SkillAdminRecord;
  onCancel: () => void;
}) {
  const [state, setState] = useState(initialActionState);
  const [confirming, setConfirming] = useState(false);

  const formRef = useRef<HTMLFormElement>(null);
  const defaults = skillFormDefaults(record);
  const errors = state.fieldErrors ?? {};
  const categories = [
    ...new Set([
      ...skillCategorySuggestions,
      ...data.records.map((skill) => skill.category),
    ]),
  ];

  return (
    <section className="admin-panel achievement-admin-editor" aria-labelledby="skill-editor-title">
      <div className="admin-panel__heading">
        <p className="page-eyebrow">CAPABILITY / {record ? "EDIT" : "NEW"}</p>
        <h2 id="skill-editor-title">{record ? "Revise skill" : "Add skill"}</h2>
      </div>
      <form
        className="achievement-admin-form"
        onSubmit={(event) => {
          event.preventDefault();
          setConfirming(true);
        }}
        ref={formRef}
      >
        {record && <input name="id" type="hidden" value={record.id} />}
        <div className="achievement-admin-form__grid">
          <label className="achievement-admin-field">
            <span>Skill name</span>
            <input aria-invalid={Boolean(errors.title)} defaultValue={defaults.title} maxLength={160} name="title" required />
            {errors.title && <span className="achievement-admin-error" role="alert">{errors.title}</span>}
          </label>
          <label className="achievement-admin-field">
            <span>Public URL slug</span>
            <input aria-invalid={Boolean(errors.slug)} autoCapitalize="none" defaultValue={defaults.slug} maxLength={120} name="slug" required />
            {errors.slug && <span className="achievement-admin-error" role="alert">{errors.slug}</span>}
          </label>
          <label className="achievement-admin-field">
            <span>Category</span>
            <input aria-invalid={Boolean(errors.category)} defaultValue={defaults.category} list="skill-category-suggestions" maxLength={80} name="category" required />
            <datalist id="skill-category-suggestions">
              {categories.map((category) => <option key={category} value={category} />)}
            </datalist>
            {errors.category && <span className="achievement-admin-error" role="alert">{errors.category}</span>}
          </label>
          <label className="achievement-admin-field">
            <span>Level</span>
            <select defaultValue={defaults.level} name="level">
              {skillLevels.map((value) => <option key={value} value={value}>{displayValue(value)}</option>)}
            </select>
            {errors.level && <span className="achievement-admin-error" role="alert">{errors.level}</span>}
          </label>
          <label className="achievement-admin-field">
            <span>Importance</span>
            <select defaultValue={defaults.importance} name="importance">
              {skillImportances.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
            {errors.importance && <span className="achievement-admin-error" role="alert">{errors.importance}</span>}
          </label>
          <label className="achievement-admin-field">
            <span>Verification</span>
            <select defaultValue={defaults.verification} name="verification">
              {skillVerificationStates.map((value) => <option key={value} value={value}>{displayValue(value)}</option>)}
            </select>
            {errors.verification && <span className="achievement-admin-error" role="alert">{errors.verification}</span>}
          </label>
          <label className="achievement-admin-field">
            <span>Visibility</span>
            <select defaultValue={defaults.visibility} name="visibility">
              {skillVisibilityStates.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
            {errors.visibility && <span className="achievement-admin-error" role="alert">{errors.visibility}</span>}
          </label>
          <label className="achievement-admin-field">
            <span>Publication state</span>
            <select defaultValue={defaults.publication_state} name="publication_state">
              {skillPublicationStates.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
            {errors.publication_state && <span className="achievement-admin-error" role="alert">{errors.publication_state}</span>}
          </label>
          <label className="achievement-admin-field">
            <span>Sort order</span>
            <input aria-invalid={Boolean(errors.sort_order)} defaultValue={defaults.sort_order} inputMode="numeric" name="sort_order" type="number" />
            {errors.sort_order && <span className="achievement-admin-error" role="alert">{errors.sort_order}</span>}
          </label>
          <label className="achievement-admin-field achievement-admin-field--wide">
            <span>Short description</span>
            <textarea aria-invalid={Boolean(errors.short_description)} defaultValue={defaults.short_description} maxLength={320} name="short_description" required rows={3} />
            {errors.short_description && <span className="achievement-admin-error" role="alert">{errors.short_description}</span>}
          </label>
          <label className="achievement-admin-field achievement-admin-field--wide">
            <span>Description</span>
            <textarea aria-invalid={Boolean(errors.full_description)} defaultValue={defaults.full_description} maxLength={10000} name="full_description" required rows={7} />
            {errors.full_description && <span className="achievement-admin-error" role="alert">{errors.full_description}</span>}
          </label>
        </div>

        <label className="achievement-admin-featured">
          <input defaultChecked={defaults.featured} name="featured" type="checkbox" />
          <span>Feature this verified, public, published skill</span>
        </label>
        {errors.featured && <p className="achievement-admin-error" role="alert">{errors.featured}</p>}
        {errors.id && <p className="achievement-admin-error" role="alert">{errors.id}</p>}

        <div className="achievement-admin-relations-grid">
          <RelationChoices label="Related achievements" name="achievement_ids" options={data.achievements} selected={defaults.achievement_ids} />
          <RelationChoices label="Related projects" name="project_ids" options={data.projects} selected={defaults.project_ids} />
          <RelationChoices label="Related missions" name="mission_ids" options={data.missions} selected={defaults.mission_ids} />
          <RelationChoices label="Related knowledge notes" name="knowledge_note_ids" options={data.knowledgeNotes} selected={defaults.knowledge_note_ids} />
          <SkillRelationshipEditor options={data.records} record={record} relations={defaults.skill_relationships} />
        </div>
        {errors.achievement_ids && <p className="achievement-admin-error" role="alert">{errors.achievement_ids}</p>}
        {errors.project_ids && <p className="achievement-admin-error" role="alert">{errors.project_ids}</p>}
        {errors.mission_ids && <p className="achievement-admin-error" role="alert">{errors.mission_ids}</p>}
        {errors.knowledge_note_ids && <p className="achievement-admin-error" role="alert">{errors.knowledge_note_ids}</p>}
        {errors.skill_relationships && <p className="achievement-admin-error" role="alert">{errors.skill_relationships}</p>}

        <p className="achievement-admin-hint">
          Progress is not stored by the current skills schema; level is the persistent capability measure.
        </p>
        {state.message && <p className="achievement-admin-feedback" role={state.status === "success" ? "status" : "alert"}>{state.message}</p>}
        <div className="achievement-admin-form__actions">
          <button className="admin-action-button" type="submit">
            Continue to secure save
          </button>
          <button className="admin-action-button admin-action-button--ghost" onClick={onCancel} type="button">
            {state.status === "success" ? "Done" : "Cancel"}
          </button>
        </div>
      </form>
      {confirming && (
        <FreshMfaConfirmation
          description="The skill fields and relationship changes will be saved together."
          onCancel={() => setConfirming(false)}
          onConfirm={async (code) => {
            const form = formRef.current;
            if (!form) {
              return {
                success: false,
                message: "The skill form is unavailable. No changes were made.",
              };
            }
            const formData = new FormData(form);
            formData.set("mfa_code", code);
            const nextState = await saveSkillAction(state, formData);
            setState(nextState);
            if (nextState.status === "success") onCancel();
            return {
              success: nextState.status === "success",
              message: nextState.message ?? "The skill update could not be completed.",
            };
          }}
          operation={record ? "Update skill" : "Create skill"}
        />
      )}
    </section>
  );
}

export function SkillManager({
  data,
  initialEditId,
}: {
  data: Extract<SkillAdminData, { status: "ready" }>;
  initialEditId?: string;
}) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [level, setLevel] = useState("");
  const [verification, setVerification] = useState("");
  const [publicationState, setPublicationState] = useState("");
  const [sortBy, setSortBy] = useState<"order" | "title" | "updated">("order");
  const [editingId, setEditingId] = useState(initialEditId ?? "");
  const [creating, setCreating] = useState(false);
  const router = useRouter();

  const records = useMemo(
    () =>
      filterAndSortSkills(data.records, {
        search,
        category,
        level,
        verification,
        publicationState,
        sortBy,
      }),
    [category, data.records, level, publicationState, search, sortBy, verification],
  );
  const editRecord = data.records.find((record) => record.id === editingId);
  const closeEditor = () => {
    setCreating(false);
    setEditingId("");
    router.refresh();
  };
  const categories = [
    ...new Set([
      ...skillCategorySuggestions,
      ...data.records.map((record) => record.category),
    ]),
  ];

  return (
    <div className="admin-dashboard achievement-admin skill-admin">
      <header className="admin-panel achievement-admin__intro">
        <div className="admin-panel__heading">
          <p className="page-eyebrow">ARCHIVE / CAPABILITIES</p>
          <h2>Skill records</h2>
          <p>Manage skill levels, verification, publication, and connected evidence.</p>
        </div>
        <button className="admin-action-button" onClick={() => { setEditingId(""); setCreating(true); }} type="button">
          Add skill
        </button>
      </header>

      {creating || editRecord ? (
        <SkillEditor
          data={data}
          key={editRecord?.id ?? "new-skill"}
          onCancel={closeEditor}
          record={editRecord}
        />
      ) : (
        <section className="admin-panel" aria-labelledby="skill-list-title">
          <div className="admin-panel__heading">
            <p className="page-eyebrow">COLLECTION / {data.records.length} RECORDS</p>
            <h2 id="skill-list-title">Skills archive</h2>
          </div>
          <div className="achievement-admin-filters">
            <label>
              <span>Search by skill name</span>
              <input onChange={(event) => setSearch(event.currentTarget.value)} placeholder="Skill title" type="search" value={search} />
            </label>
            <label>
              <span>Category</span>
              <select onChange={(event) => setCategory(event.currentTarget.value)} value={category}>
                <option value="">All categories</option>
                {categories.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <label>
              <span>Level</span>
              <select onChange={(event) => setLevel(event.currentTarget.value)} value={level}>
                <option value="">All levels</option>
                {skillLevels.map((value) => <option key={value} value={value}>{displayValue(value)}</option>)}
              </select>
            </label>
            <label>
              <span>Verification</span>
              <select onChange={(event) => setVerification(event.currentTarget.value)} value={verification}>
                <option value="">All verification states</option>
                {skillVerificationStates.map((value) => <option key={value} value={value}>{displayValue(value)}</option>)}
              </select>
            </label>
            <label>
              <span>Publication</span>
              <select onChange={(event) => setPublicationState(event.currentTarget.value)} value={publicationState}>
                <option value="">All publication states</option>
                {skillPublicationStates.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <label>
              <span>Sort by</span>
              <select onChange={(event) => setSortBy(event.currentTarget.value as "order" | "title" | "updated")} value={sortBy}>
                <option value="order">Sort order</option>
                <option value="title">Title</option>
                <option value="updated">Recently updated</option>
              </select>
            </label>
          </div>

          {data.records.length === 0 ? (
            <div className="admin-empty-state archive-surface" role="status">
              <p>No skill records yet.</p>
              <span>Create the first real skill when ready. No sample content is added.</span>
            </div>
          ) : records.length === 0 ? (
            <div className="admin-empty-state archive-surface" role="status">
              <p>No matching skills.</p>
              <span>Adjust the search or filters to widen this archive view.</span>
            </div>
          ) : (
            <div className="achievement-admin-table-wrap">
              <table className="achievement-admin-table skill-admin-table">
                <thead>
                  <tr>
                    <th scope="col">Skill</th>
                    <th scope="col">Category</th>
                    <th scope="col">Level</th>
                    <th scope="col">State</th>
                    <th scope="col">Sort order</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((record) => (
                    <tr key={record.id}>
                      <th scope="row">
                        <span className="achievement-admin-table__title">{record.title}</span>
                        <span className="achievement-admin-table__slug">/{record.slug}</span>
                      </th>
                      <td>{record.category}</td>
                      <td>{displayValue(record.level)} / {record.importance}</td>
                      <td>
                        <span className="achievement-admin-status">
                          {displayValue(record.verification)} / {record.visibility} / {record.publication_state}
                          {record.featured ? " / featured" : ""}
                        </span>
                      </td>
                      <td>{record.sort_order}</td>
                      <td>
                        <div className="achievement-admin-row-actions">
                          <details className="achievement-admin-view">
                            <summary>View</summary>
                            <div className="achievement-admin-view__record">
                              <dl>
                                <div><dt>Created</dt><dd>{record.created_at}</dd></div>
                                <div><dt>Updated</dt><dd>{record.updated_at}</dd></div>
                                <div><dt>Related records</dt><dd>{record.achievement_ids.length} achievements, {record.project_ids.length} projects, {record.mission_ids.length} missions, {record.knowledge_note_ids.length} knowledge notes, {record.skill_relationships.length} skills</dd></div>
                              </dl>
                              <h3>Short description</h3>
                              <p>{record.short_description}</p>
                              <h3>Description</h3>
                              <p>{record.full_description}</p>
                              {record.skill_relationships.length > 0 && (
                                <>
                                  <h3>Skill relationships</h3>
                                  <ul>
                                    {record.skill_relationships.map((relation) => (
                                      <li key={`${relation.related_skill_id}-${relation.relationship_type}`}>
                                        {data.records.find((item) => item.id === relation.related_skill_id)?.title ?? "Unavailable skill"} — {relation.relationship_type}
                                      </li>
                                    ))}
                                  </ul>
                                </>
                              )}
                            </div>
                          </details>
                          <button className="achievement-admin-text-button" onClick={() => { setCreating(false); setEditingId(record.id); }} type="button">Edit</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
      <div className="achievement-admin-bottom-link"><Link href="/admin">Return to dashboard</Link></div>
    </div>
  );
}
