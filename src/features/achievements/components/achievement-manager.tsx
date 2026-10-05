"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useMemo, useState } from "react";
import {
  achievementCategories,
  achievementImportances,
  achievementRarities,
  publicationStates,
  verificationStates,
  visibilityStates,
  achievementFormDefaults,
  type AchievementFormValues,
} from "@/features/achievements/server/validation";
import type {
  AchievementAdminData,
  AchievementAdminOption,
  AchievementAdminRow,
} from "@/features/achievements/server/admin-repository";
import {
  deleteAchievementAction,
  saveAchievementAction,
  setAchievementStateAction,
  type AchievementActionState,
} from "@/features/achievements/server/actions";

const initialActionState: AchievementActionState = { status: "idle" };

const noticeCopy: Record<string, string> = {
  created: "Achievement created.",
  updated: "Achievement updated.",
  published: "Achievement published to the public archive.",
  unpublished: "Achievement unpublished and removed from featured selection.",
  featured: "Achievement added to the featured archive.",
  unfeatured: "Achievement removed from featured selection.",
  deleted: "Achievement deleted.",
  "publish-requires-verified": "Verify and make this achievement public before publishing.",
  "feature-requires-published": "Only a verified, public, published achievement can be featured.",
  "linked-timeline": "This record is linked to timeline events. Remove those references before deleting it.",
  unavailable: "The authenticated Supabase database is not available.",
  error: "The request could not be completed.",
  invalid: "The request was invalid. Review the selected record and try again.",
};

function formatDate(date: string | null) {
  if (!date) return "Undated";
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
}

function StatusLabel({ record }: { record: AchievementAdminRow }) {
  return (
    <span className="achievement-admin-status">
      {record.verification.replaceAll("_", " ")} / {record.publication_state}
    </span>
  );
}

function RelationChoices({
  label,
  name,
  options,
  selected,
}: {
  label: string;
  name: string;
  options: readonly AchievementAdminOption[];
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

function AchievementEditor({
  record,
  projects,
  certificates,
  skills,
  missions,
  resumeVersions,
  tags,
  media,
  onCancel,
}: {
  record?: AchievementAdminRow;
  projects: readonly AchievementAdminOption[];
  certificates: readonly AchievementAdminOption[];
  skills: readonly AchievementAdminOption[];
  missions: readonly AchievementAdminOption[];
  resumeVersions: readonly AchievementAdminOption[];
  tags: readonly AchievementAdminOption[];
  media: readonly AchievementAdminOption[];
  onCancel: () => void;
}) {
  const [state, action, pending] = useActionState(saveAchievementAction, initialActionState);
  const defaults: AchievementFormValues = achievementFormDefaults(record);
  const errors = state.fieldErrors ?? {};

  return (
    <section className="admin-panel achievement-admin-editor" aria-labelledby="achievement-editor-title">
      <div className="admin-panel__heading">
        <p className="page-eyebrow">RECORD / {record ? "EDIT" : "NEW"}</p>
        <h2 id="achievement-editor-title">{record ? "Revise achievement" : "Add achievement"}</h2>
      </div>

      <form action={action} className="achievement-admin-form">
        {record && <input name="id" type="hidden" value={record.id} />}
        <div className="achievement-admin-form__grid">
          <label className="achievement-admin-field">
            <span>Title</span>
            <input aria-describedby={errors.title ? "achievement-title-error" : undefined} aria-invalid={Boolean(errors.title)} defaultValue={defaults.title} maxLength={160} name="title" required />
            {errors.title && <span className="achievement-admin-error" id="achievement-title-error" role="alert">{errors.title}</span>}
          </label>
          <label className="achievement-admin-field">
            <span>Public URL slug</span>
            <input aria-describedby={errors.slug ? "achievement-slug-error" : undefined} aria-invalid={Boolean(errors.slug)} autoCapitalize="none" defaultValue={defaults.slug} maxLength={120} name="slug" required />
            {errors.slug && <span className="achievement-admin-error" id="achievement-slug-error" role="alert">{errors.slug}</span>}
          </label>
          <label className="achievement-admin-field">
            <span>Date</span>
            <input aria-describedby={errors.occurred_on ? "achievement-date-error" : undefined} aria-invalid={Boolean(errors.occurred_on)} defaultValue={defaults.occurred_on ?? ""} name="occurred_on" type="date" />
            {errors.occurred_on && <span className="achievement-admin-error" id="achievement-date-error" role="alert">{errors.occurred_on}</span>}
          </label>
          <label className="achievement-admin-field">
            <span>Category</span>
            <select defaultValue={defaults.category} name="category">
              {achievementCategories.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
            {errors.category && <span className="achievement-admin-error" role="alert">{errors.category}</span>}
          </label>
          <label className="achievement-admin-field">
            <span>Importance</span>
            <select defaultValue={defaults.importance} name="importance">
              {achievementImportances.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
            {errors.importance && <span className="achievement-admin-error" role="alert">{errors.importance}</span>}
          </label>
          <label className="achievement-admin-field">
            <span>Rarity</span>
            <select defaultValue={defaults.rarity} name="rarity">
              {achievementRarities.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
            {errors.rarity && <span className="achievement-admin-error" role="alert">{errors.rarity}</span>}
          </label>
          <label className="achievement-admin-field">
            <span>Verification</span>
            <select defaultValue={defaults.verification} name="verification">
              {verificationStates.map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
            </select>
            {errors.verification && <span className="achievement-admin-error" role="alert">{errors.verification}</span>}
          </label>
          <label className="achievement-admin-field">
            <span>Visibility</span>
            <select defaultValue={defaults.visibility} name="visibility">
              {visibilityStates.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
            {errors.visibility && <span className="achievement-admin-error" role="alert">{errors.visibility}</span>}
          </label>
          <label className="achievement-admin-field">
            <span>Publication</span>
            <select defaultValue={defaults.publication_state} name="publication_state">
              {publicationStates.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
            {errors.publication_state && <span className="achievement-admin-error" role="alert">{errors.publication_state}</span>}
          </label>
          <label className="achievement-admin-field achievement-admin-field--wide">
            <span>Short description</span>
            <textarea aria-describedby={errors.short_description ? "achievement-short-error" : undefined} aria-invalid={Boolean(errors.short_description)} defaultValue={defaults.short_description} maxLength={320} name="short_description" required rows={3} />
            {errors.short_description && <span className="achievement-admin-error" id="achievement-short-error" role="alert">{errors.short_description}</span>}
          </label>
          <label className="achievement-admin-field achievement-admin-field--wide">
            <span>Full description</span>
            <textarea aria-describedby={errors.full_description ? "achievement-full-error" : undefined} aria-invalid={Boolean(errors.full_description)} defaultValue={defaults.full_description} maxLength={10000} name="full_description" required rows={7} />
            {errors.full_description && <span className="achievement-admin-error" id="achievement-full-error" role="alert">{errors.full_description}</span>}
          </label>
        </div>

        <label className="achievement-admin-featured">
          <input defaultChecked={defaults.featured} name="featured" type="checkbox" />
          <span>Feature this verified public record</span>
        </label>
        {errors.featured && <p className="achievement-admin-error" role="alert">{errors.featured}</p>}
        {errors.id && <p className="achievement-admin-error" role="alert">{errors.id}</p>}

        <div className="achievement-admin-relations-grid">
          <RelationChoices label="Related projects" name="project_ids" options={projects} selected={defaults.project_ids} />
          <RelationChoices label="Related certificates" name="certificate_ids" options={certificates} selected={defaults.certificate_ids} />
          <RelationChoices label="Related skills" name="skill_ids" options={skills} selected={defaults.skill_ids} />
          <RelationChoices label="Related missions" name="mission_ids" options={missions} selected={defaults.mission_ids} />
          <RelationChoices label="Related resume versions" name="resume_version_ids" options={resumeVersions} selected={defaults.resume_version_ids} />
          <RelationChoices label="Tags" name="tag_ids" options={tags} selected={defaults.tag_ids} />
          <RelationChoices label="Evidence media" name="media_ids" options={media} selected={defaults.media_ids} />
        </div>

        {state.message && <p className="achievement-admin-feedback" role={state.status === "success" ? "status" : "alert"}>{state.message}</p>}
        <p className="achievement-admin-hint">
          The database schema does not yet include separate learned, impact, or organization fields; use the full description for this release.
        </p>
        <div className="achievement-admin-form__actions">
          <button className="admin-action-button" disabled={pending} type="submit">
            {pending ? "Saving record…" : "Save achievement"}
          </button>
          <button className="admin-action-button admin-action-button--ghost" onClick={onCancel} type="button">{state.status === "success" ? "Return to records" : "Cancel"}</button>
        </div>
        <p aria-live="polite" className="admin-visually-hidden" role="status">{pending ? "Saving achievement" : ""}</p>
      </form>
    </section>
  );
}

export function AchievementManager({
  data,
  initialEditId,
  notice,
}: {
  data: Extract<AchievementAdminData, { status: "ready" }>;
  initialEditId?: string;
  notice?: string;
}) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("updated");
  const [editingId, setEditingId] = useState(initialEditId ?? "");
  const [creating, setCreating] = useState(false);
  const router = useRouter();
  const closeEditor = () => {
    setCreating(false);
    setEditingId("");
    router.refresh();
  };
  const records = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase();
    return [...data.records]
      .filter((record) => {
        const matchesSearch = !normalizedSearch || `${record.title} ${record.slug} ${record.category}`.toLocaleLowerCase().includes(normalizedSearch);
        const matchesFilter = filter === "all" || record.publication_state === filter || record.verification === filter || (filter === "featured" && record.featured);
        return matchesSearch && matchesFilter;
      })
      .sort((left, right) => sort === "title"
        ? left.title.localeCompare(right.title)
        : sort === "date"
          ? (right.occurred_on ?? "").localeCompare(left.occurred_on ?? "")
          : right.updated_at.localeCompare(left.updated_at));
  }, [data.records, filter, search, sort]);
  const editRecord = data.records.find((record) => record.id === editingId);

  return (
    <div className="admin-dashboard achievement-admin">
      <header className="admin-panel achievement-admin__intro">
        <div className="admin-panel__heading">
          <p className="page-eyebrow">ARCHIVE / EVIDENCE</p>
          <h2>Achievement records</h2>
          <p>Review, verify, and publish the records that document the journey.</p>
        </div>
        <button className="admin-action-button" onClick={() => { setEditingId(""); setCreating(true); }} type="button">
          Add achievement
        </button>
      </header>

      {notice && noticeCopy[notice] && <p className="achievement-admin-notice" role="status">{noticeCopy[notice]}</p>}

      {creating || editRecord ? (
        <AchievementEditor
          certificates={data.certificates}
          media={data.media}
          missions={data.missions}
          onCancel={closeEditor}
          projects={data.projects}
          record={editRecord}
          resumeVersions={data.resumeVersions}
          skills={data.skills}
          tags={data.tags}
        />
      ) : (
        <section className="admin-panel" aria-labelledby="achievement-list-title">
          <div className="admin-panel__heading">
            <p className="page-eyebrow">COLLECTION / {data.records.length} RECORDS</p>
            <h2 id="achievement-list-title">Achievement archive</h2>
          </div>
          <div className="achievement-admin-filters">
            <label>
              <span>Search records</span>
              <input onChange={(event) => setSearch(event.currentTarget.value)} placeholder="Title, slug, category" type="search" value={search} />
            </label>
            <label>
              <span>Filter</span>
              <select onChange={(event) => setFilter(event.currentTarget.value)} value={filter}>
                <option value="all">All records</option>
                <option value="draft">Draft</option>
                <option value="pending_verification">Pending verification</option>
                <option value="verified">Verified</option>
                <option value="published">Published</option>
                <option value="archived">Archived</option>
                <option value="featured">Featured</option>
              </select>
            </label>
            <label>
              <span>Sort by</span>
              <select onChange={(event) => setSort(event.currentTarget.value)} value={sort}>
                <option value="updated">Recently updated</option>
                <option value="title">Title</option>
                <option value="date">Achievement date</option>
              </select>
            </label>
          </div>

          {data.records.length === 0 ? (
            <div className="admin-empty-state archive-surface" role="status">
              <p>No achievement records yet.</p>
              <span>Create the first real record when you are ready. No sample content is added.</span>
            </div>
          ) : records.length === 0 ? (
            <div className="admin-empty-state archive-surface" role="status">
              <p>No matching records.</p>
              <span>Adjust the search or filter to widen this archive view.</span>
            </div>
          ) : (
            <div className="achievement-admin-table-wrap">
              <table className="achievement-admin-table">
                <thead>
                  <tr><th scope="col">Achievement</th><th scope="col">Recorded</th><th scope="col">State</th><th scope="col">Featured</th><th scope="col">Actions</th></tr>
                </thead>
                <tbody>
                  {records.map((record) => (
                    <tr key={record.id}>
                      <th scope="row">
                        <span className="achievement-admin-table__title">{record.title}</span>
                        <span className="achievement-admin-table__slug">/{record.slug}</span>
                      </th>
                      <td>{formatDate(record.occurred_on)}</td>
                      <td><StatusLabel record={record} /></td>
                      <td>{record.featured ? "Selected" : "Not featured"}</td>
                      <td>
                        <div className="achievement-admin-row-actions">
                          <details className="achievement-admin-view">
                            <summary>View</summary>
                            <div className="achievement-admin-view__record">
                              <dl>
                                <div><dt>Category</dt><dd>{record.category}</dd></div>
                                <div><dt>Importance</dt><dd>{record.importance}</dd></div>
                                <div><dt>Rarity</dt><dd>{record.rarity}</dd></div>
                                <div><dt>Visibility</dt><dd>{record.visibility}</dd></div>
                                <div><dt>Publication</dt><dd>{record.publication_state}</dd></div>
                              </dl>
                              <h3>Short description</h3>
                              <p>{record.short_description}</p>
                              <h3>Full description</h3>
                              <p>{record.full_description}</p>
                              <p className="achievement-admin-hint">
                                Relationships: {record.project_ids.length} projects, {record.certificate_ids.length} certificates, {record.skill_ids.length} skills, {record.mission_ids.length} missions, {record.resume_version_ids.length} resume versions, {record.tag_ids.length} tags, {record.media_ids.length} evidence files.
                              </p>
                            </div>
                          </details>
                          <button className="achievement-admin-text-button" onClick={() => { setCreating(false); setEditingId(record.id); }} type="button">Edit</button>
                          <form action={setAchievementStateAction}>
                            <input name="id" type="hidden" value={record.id} />
                            <input name="field" type="hidden" value="publication_state" />
                            <input name="enabled" type="hidden" value={record.publication_state !== "published" ? "true" : "false"} />
                            <button className="achievement-admin-text-button" type="submit">{record.publication_state === "published" ? "Unpublish" : "Publish"}</button>
                          </form>
                          <form action={setAchievementStateAction}>
                            <input name="id" type="hidden" value={record.id} />
                            <input name="field" type="hidden" value="featured" />
                            <input name="enabled" type="hidden" value={record.featured ? "false" : "true"} />
                            <button className="achievement-admin-text-button" type="submit">{record.featured ? "Unfeature" : "Feature"}</button>
                          </form>
                          <details className="achievement-admin-delete">
                            <summary>Delete</summary>
                            <div className="achievement-admin-delete__confirm">
                              <p>Delete “{record.title}”? This cannot be undone. Linked timeline records must be removed first.</p>
                              <form action={deleteAchievementAction}>
                                <input name="id" type="hidden" value={record.id} />
                                <input name="confirm" type="hidden" value="yes" />
                                <button className="achievement-admin-danger" type="submit">Confirm delete</button>
                              </form>
                            </div>
                          </details>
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