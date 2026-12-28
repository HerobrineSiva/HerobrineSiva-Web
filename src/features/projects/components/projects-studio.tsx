"use client";

import Image, { type ImageLoaderProps } from "next/image";
import Link from "next/link";
import { useActionState, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  deleteProjectAction,
  saveProjectAction,
  setProjectPublicationAction,
  type ProjectActionResult,
} from "@/features/projects/server/actions";
import type {
  ProjectAdminRecord,
  ProjectsAdminData,
} from "@/features/projects/server/admin-repository";
import {
  projectCategoryOptions,
  projectStatusOptions,
  projectVisibilityValues,
} from "@/features/projects/server/validation";
import type { ProjectCategoryKey } from "@/features/projects/types";
import { MorphingActionButton } from "@/components/ui/morphing-action-button";

const initialState: ProjectActionResult | null = null;

function originalImageLoader({ src }: ImageLoaderProps) {
  return src;
}

function ProjectEditor({
  record,
  onSaved,
  onCancel,
}: {
  record?: ProjectAdminRecord;
  onSaved?: () => void;
  onCancel?: () => void;
}) {
  const [state, action, pending] = useActionState(saveProjectAction, initialState);
  const [title, setTitle] = useState(record?.title ?? "");
  const [slug, setSlug] = useState(record?.slug ?? "");
  const [summary, setSummary] = useState(record?.summary ?? "");
  const [overview, setOverview] = useState(record?.overview ?? "");
  const [status, setStatus] = useState(record?.status ?? "in_progress");
  const [year, setYear] = useState(record?.year ? String(record.year) : "");
  const [sourceUrl, setSourceUrl] = useState(record?.sourceUrl ?? "");
  const [demoUrl, setDemoUrl] = useState(record?.demoUrl ?? "");
  const [visibility, setVisibility] = useState(record?.visibility ?? "private");
  const [featured, setFeatured] = useState(record?.featured ?? false);
  const [sortOrder, setSortOrder] = useState(String(record?.sortOrder ?? 0));
  const [categories, setCategories] = useState<Set<ProjectCategoryKey>>(
    () => new Set(record?.categories ?? ["web"]),
  );
  const [technologies, setTechnologies] = useState(
    record?.technologies.join(", ") ?? "",
  );
  const [challenge, setChallenge] = useState(record?.challenge ?? "");
  const [approach, setApproach] = useState(record?.approach ?? "");
  const [outcome, setOutcome] = useState(record?.outcome ?? "");
  const [lessonsLearned, setLessonsLearned] = useState(
    record?.lessonsLearned ?? "",
  );
  const [retainedMediaIds, setRetainedMediaIds] = useState(
    () => new Set(record?.images.map((image) => image.mediaId) ?? []),
  );
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const router = useRouter();

  const previews = useMemo(
    () =>
      selectedFiles.map((file) => ({
        file,
        url: URL.createObjectURL(file),
      })),
    [selectedFiles],
  );

  useEffect(
    () => () => previews.forEach(({ url }) => URL.revokeObjectURL(url)),
    [previews],
  );

  useEffect(() => {
    if (state?.status === "success") {
      router.refresh();
      onSaved?.();
    }
  }, [onSaved, router, state]);

  const fieldErrors =
    state && state.status !== "success" ? state.fieldErrors : undefined;
  const availableSlots = Math.max(0, 6 - retainedMediaIds.size);

  function toggleCategory(value: ProjectCategoryKey, checked: boolean) {
    setCategories((current) => {
      const next = new Set(current);
      if (checked) next.add(value);
      else next.delete(value);
      return next;
    });
  }

  return (
    <form action={action} className="achievement-admin-form">
      <input name="id" type="hidden" value={record?.id ?? ""} />

      <div className="achievement-admin-form__grid">
        <label className="achievement-admin-field">
          <span>Project title</span>
          <input
            aria-invalid={Boolean(fieldErrors?.title)}
            maxLength={160}
            name="title"
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Legacy Archive Platform"
            required
            value={title}
          />
          {fieldErrors?.title && (
            <span className="achievement-admin-error" role="alert">
              {fieldErrors.title}
            </span>
          )}
        </label>

        <label className="achievement-admin-field">
          <span>Public URL slug</span>
          <input
            aria-invalid={Boolean(fieldErrors?.slug)}
            autoCapitalize="none"
            maxLength={120}
            name="slug"
            onChange={(event) => setSlug(event.target.value)}
            placeholder="legacy-archive-platform"
            value={slug}
          />
          <span className="achievement-admin-hint">
            Leave blank to generate from title.
          </span>
          {fieldErrors?.slug && (
            <span className="achievement-admin-error" role="alert">
              {fieldErrors.slug}
            </span>
          )}
        </label>

        <label className="achievement-admin-field">
          <span>Build status</span>
          <select
            name="status"
            onChange={(event) =>
              setStatus(event.target.value as ProjectAdminRecord["status"])
            }
            value={status}
          >
            {projectStatusOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="achievement-admin-field">
          <span>Year</span>
          <input
            aria-invalid={Boolean(fieldErrors?.year)}
            inputMode="numeric"
            max={9999}
            min={1900}
            name="year"
            onChange={(event) => setYear(event.target.value)}
            placeholder="2026"
            type="number"
            value={year}
          />
          {fieldErrors?.year && (
            <span className="achievement-admin-error" role="alert">
              {fieldErrors.year}
            </span>
          )}
        </label>

        <label className="achievement-admin-field">
          <span>Visibility</span>
          <select
            aria-invalid={Boolean(fieldErrors?.visibility)}
            name="visibility"
            onChange={(event) =>
              setVisibility(
                event.target.value as ProjectAdminRecord["visibility"],
              )
            }
            value={visibility}
          >
            {projectVisibilityValues.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          {fieldErrors?.visibility && (
            <span className="achievement-admin-error" role="alert">
              {fieldErrors.visibility}
            </span>
          )}
        </label>

        <label className="achievement-admin-field">
          <span>Sort order</span>
          <input
            aria-invalid={Boolean(fieldErrors?.sortOrder)}
            max={9999}
            min={0}
            name="sortOrder"
            onChange={(event) => setSortOrder(event.target.value)}
            type="number"
            value={sortOrder}
          />
          {fieldErrors?.sortOrder && (
            <span className="achievement-admin-error" role="alert">
              {fieldErrors.sortOrder}
            </span>
          )}
        </label>

        <label className="achievement-admin-field">
          <span>GitHub / Source URL</span>
          <input
            aria-invalid={Boolean(fieldErrors?.sourceUrl)}
            maxLength={500}
            name="sourceUrl"
            onChange={(event) => setSourceUrl(event.target.value)}
            placeholder="https://github.com/username/repo"
            type="url"
            value={sourceUrl}
          />
          {fieldErrors?.sourceUrl && (
            <span className="achievement-admin-error" role="alert">
              {fieldErrors.sourceUrl}
            </span>
          )}
        </label>

        <label className="achievement-admin-field">
          <span>Live demo URL</span>
          <input
            aria-invalid={Boolean(fieldErrors?.demoUrl)}
            maxLength={500}
            name="demoUrl"
            onChange={(event) => setDemoUrl(event.target.value)}
            placeholder="https://example.com"
            type="url"
            value={demoUrl}
          />
          {fieldErrors?.demoUrl && (
            <span className="achievement-admin-error" role="alert">
              {fieldErrors.demoUrl}
            </span>
          )}
        </label>

        <label className="achievement-admin-field achievement-admin-field--wide">
          <span>Summary</span>
          <textarea
            aria-invalid={Boolean(fieldErrors?.summary)}
            maxLength={320}
            name="summary"
            onChange={(event) => setSummary(event.target.value)}
            placeholder="Concise description shown on the project card."
            required
            rows={2}
            value={summary}
          />
          {fieldErrors?.summary && (
            <span className="achievement-admin-error" role="alert">
              {fieldErrors.summary}
            </span>
          )}
        </label>

        <label className="achievement-admin-field achievement-admin-field--wide">
          <span>Overview</span>
          <textarea
            aria-invalid={Boolean(fieldErrors?.overview)}
            maxLength={10000}
            name="overview"
            onChange={(event) => setOverview(event.target.value)}
            placeholder="Detailed description of architecture, scope, and implementation."
            required
            rows={5}
            value={overview}
          />
          {fieldErrors?.overview && (
            <span className="achievement-admin-error" role="alert">
              {fieldErrors.overview}
            </span>
          )}
        </label>

        <label className="achievement-admin-field achievement-admin-field--wide">
          <span>Technologies (comma-separated)</span>
          <input
            aria-invalid={Boolean(fieldErrors?.technologies)}
            name="technologies"
            onChange={(event) => setTechnologies(event.target.value)}
            placeholder="Next.js, TypeScript, Supabase, PostgreSQL"
            value={technologies}
          />
          {fieldErrors?.technologies && (
            <span className="achievement-admin-error" role="alert">
              {fieldErrors.technologies}
            </span>
          )}
        </label>
      </div>

      <fieldset className="hall-admin-images">
        <legend>Categories</legend>
        <div className="achievement-admin-row-actions">
          {projectCategoryOptions.map((option) => (
            <label key={option.value}>
              <input
                checked={categories.has(option.value)}
                name="categories"
                onChange={(event) =>
                  toggleCategory(option.value, event.target.checked)
                }
                type="checkbox"
                value={option.value}
              />{" "}
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="achievement-admin-featured">
        <input
          checked={featured}
          name="featured"
          onChange={(event) => setFeatured(event.target.checked)}
          type="checkbox"
        />
        <span>Feature this project on the public showcase</span>
      </label>

      {record && record.images.length > 0 && (
        <fieldset className="hall-admin-images">
          <legend>Attached project images (first retained image is thumbnail)</legend>
          <div className="hall-admin-images__grid">
            {record.images.map((image) => (
              <label className="hall-admin-image-choice" key={image.mediaId}>
                <Image
                  alt={image.altText || image.filename}
                  fill
                  loader={originalImageLoader}
                  sizes="10rem"
                  src={image.url}
                  unoptimized
                />
                <input
                  checked={retainedMediaIds.has(image.mediaId)}
                  name="mediaIds"
                  onChange={(event) => {
                    setRetainedMediaIds((current) => {
                      const next = new Set(current);
                      if (event.target.checked) next.add(image.mediaId);
                      else next.delete(image.mediaId);
                      return next;
                    });
                  }}
                  type="checkbox"
                  value={image.mediaId}
                />
                <span>Keep {image.filename}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <label className="achievement-admin-field">
        <span>Upload thumbnails & screenshots</span>
        <input
          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          disabled={pending || availableSlots === 0}
          multiple
          name="photos"
          onChange={(event) =>
            setSelectedFiles(Array.from(event.currentTarget.files ?? []))
          }
          type="file"
        />
        <span className="achievement-admin-hint">
          Up to {availableSlots} additional JPEG, PNG, or WebP images (6 total);
          10 MiB each and 20 MiB total.
        </span>
        {fieldErrors?.photos && (
          <span className="achievement-admin-error" role="alert">
            {fieldErrors.photos}
          </span>
        )}
      </label>

      {previews.length > 0 && (
        <div className="hall-admin-preview">
          <p className="page-eyebrow">NEW IMAGE PREVIEWS</p>
          <div className="hall-admin-preview__images">
            {previews.map(({ file, url }) => (
              <Image
                alt={file.name}
                height={140}
                key={`${file.name}-${file.lastModified}`}
                loader={originalImageLoader}
                src={url}
                unoptimized
                width={200}
              />
            ))}
          </div>
        </div>
      )}

      <details>
        <summary>Case study notes (optional)</summary>
        <div className="achievement-admin-form__grid">
          <label className="achievement-admin-field achievement-admin-field--wide">
            <span>Challenge</span>
            <textarea
              maxLength={5000}
              name="challenge"
              onChange={(event) => setChallenge(event.target.value)}
              rows={3}
              value={challenge}
            />
          </label>
          <label className="achievement-admin-field achievement-admin-field--wide">
            <span>Approach</span>
            <textarea
              maxLength={5000}
              name="approach"
              onChange={(event) => setApproach(event.target.value)}
              rows={3}
              value={approach}
            />
          </label>
          <label className="achievement-admin-field achievement-admin-field--wide">
            <span>Outcome</span>
            <textarea
              maxLength={5000}
              name="outcome"
              onChange={(event) => setOutcome(event.target.value)}
              rows={3}
              value={outcome}
            />
          </label>
          <label className="achievement-admin-field achievement-admin-field--wide">
            <span>Lessons learned</span>
            <textarea
              maxLength={5000}
              name="lessonsLearned"
              onChange={(event) => setLessonsLearned(event.target.value)}
              rows={3}
              value={lessonsLearned}
            />
          </label>
        </div>
      </details>

      {state && (
        <p
          className="achievement-admin-feedback"
          role={state.status === "success" ? "status" : "alert"}
        >
          {state.message}
        </p>
      )}

      <div className="achievement-admin-form__actions">
        <MorphingActionButton
          completedLabel="Draft saved ✓"
          idleLabel="Save as draft"
          name="publicationState"
          processingLabel="Saving project"
          state={pending ? "processing" : state?.status === "success" ? "completed" : "idle"}
          type="submit"
          value="draft"
          variant="ghost"
        />
        <MorphingActionButton
          completedLabel="Project saved ✓"
          idleLabel={record?.publicationState === "published" ? "Save & publish" : "Publish project"}
          name="publicationState"
          onClick={() => setVisibility("public")}
          processingLabel="Publishing project"
          state={pending ? "processing" : state?.status === "success" ? "completed" : "idle"}
          type="submit"
          value="published"
        />
        <MorphingActionButton
          completedLabel="Archived ✓"
          idleLabel="Save as archived"
          name="publicationState"
          processingLabel="Archiving project"
          state={pending ? "processing" : state?.status === "success" ? "completed" : "idle"}
          type="submit"
          value="archived"
          variant="ghost"
        />
        {onCancel && (
          <button
            className="admin-action-button admin-action-button--ghost"
            disabled={pending}
            onClick={onCancel}
            type="button"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

export function ProjectsStudio({ data }: { data: ProjectsAdminData }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<
    "all" | "published" | "draft" | "archived" | "featured"
  >("all");
  const [creating, setCreating] = useState(false);

  if (data.status !== "ready") {
    const message =
      data.status === "forbidden"
        ? "Project management is reserved for authorized administrators."
        : data.status === "migration_missing"
          ? "Apply the Projects database migration before managing projects."
          : data.status === "unavailable"
            ? "The authenticated Supabase database is unavailable."
            : "Projects could not be loaded.";
    return (
      <section aria-labelledby="projects-admin-unavailable" className="admin-panel">
        <p className="page-eyebrow">MODULE / PROJECTS</p>
        <h2 id="projects-admin-unavailable">Projects unavailable</h2>
        <p role="alert">{message}</p>
      </section>
    );
  }

  const filteredRecords = data.records.filter((record) => {
    if (filter === "published" && record.publicationState !== "published") {
      return false;
    }
    if (filter === "draft" && record.publicationState !== "draft") {
      return false;
    }
    if (filter === "archived" && record.publicationState !== "archived") {
      return false;
    }
    if (filter === "featured" && !record.featured) {
      return false;
    }
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      record.title.toLowerCase().includes(q) ||
      record.slug.toLowerCase().includes(q) ||
      record.technologies.some((tech) => tech.toLowerCase().includes(q))
    );
  });

  function runAction(callback: () => Promise<ProjectActionResult>) {
    setFeedback("");
    startTransition(async () => {
      const result = await callback();
      setFeedback(result.message);
      if (result.status === "success") {
        router.refresh();
      }
    });
  }

  function handleDelete(record: ProjectAdminRecord) {
    if (
      !window.confirm(
        `Delete "${record.title}" permanently? Uploaded images remain in the Media Library.`,
      )
    ) {
      return;
    }
    runAction(() => deleteProjectAction(record.id, "DELETE"));
  }

  return (
    <div className="admin-dashboard achievement-admin">
      <section className="admin-panel achievement-admin__intro">
        <div className="admin-panel__heading">
          <p className="page-eyebrow">ARCHIVE / BUILD LOG</p>
          <h2>Projects</h2>
          <p>
            Manage portfolio builds, technologies, links, ordering, thumbnails,
            and draft/published/archived lifecycle.
          </p>
        </div>
        <button
          className="admin-action-button"
          onClick={() => setCreating((value) => !value)}
          type="button"
        >
          {creating ? "Close composer" : "Add project"}
        </button>
      </section>

      {feedback && (
        <p className="achievement-admin-feedback" role="status">
          {feedback}
        </p>
      )}

      {creating && (
        <section className="admin-panel" aria-labelledby="project-create-title">
          <div className="admin-panel__heading">
            <p className="page-eyebrow">PROJECT / NEW</p>
            <h2 id="project-create-title">Create project</h2>
          </div>
          <ProjectEditor
            key={`new-${data.records.length}`}
            onCancel={() => setCreating(false)}
            onSaved={() => setCreating(false)}
          />
        </section>
      )}

      <section className="admin-panel" aria-labelledby="projects-list-title">
        <div className="admin-panel__heading">
          <p className="page-eyebrow">
            COLLECTION / {data.records.length} PROJECTS
          </p>
          <h2 id="projects-list-title">Recorded projects</h2>
        </div>

        <div className="achievement-admin-filters">
          <input
            aria-label="Search projects"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by title, slug, or technology…"
            type="search"
            value={search}
          />
          <select
            aria-label="Filter projects"
            onChange={(event) =>
              setFilter(event.target.value as typeof filter)
            }
            value={filter}
          >
            <option value="all">All statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
            <option value="featured">Featured</option>
          </select>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="admin-empty-state">
            <p>
              {data.records.length === 0
                ? "No projects have been recorded yet."
                : "No projects match the current search or filter."}
            </p>
            <span>
              Drafts and archived entries remain hidden from the public
              portfolio until published.
            </span>
          </div>
        ) : (
          <ol className="hall-admin-post-list">
            {filteredRecords.map((record) => (
              <li className="hall-admin-post" key={record.id}>
                <div className="hall-admin-post__heading">
                  <div>
                    <p className="page-eyebrow">
                      {record.publicationState.toUpperCase()} ·{" "}
                      {record.visibility.toUpperCase()}
                      {record.featured ? " · FEATURED" : ""} · ORDER{" "}
                      {record.sortOrder}
                    </p>
                    <h3>{record.title}</h3>
                    <p>
                      /projects/{record.slug}
                      {record.technologies.length > 0
                        ? ` · ${record.technologies.join(", ")}`
                        : ""}
                    </p>
                  </div>

                  <div className="achievement-admin-row-actions">
                    {record.publicationState === "published" && (
                      <Link
                        className="achievement-admin-text-button"
                        href={`/projects/${record.slug}`}
                      >
                        View public
                      </Link>
                    )}
                    {record.publicationState !== "published" && (
                      <button
                        className="achievement-admin-text-button"
                        disabled={pending}
                        onClick={() =>
                          runAction(() =>
                            setProjectPublicationAction(record.id, "published"),
                          )
                        }
                        type="button"
                      >
                        Publish
                      </button>
                    )}
                    {record.publicationState !== "draft" && (
                      <button
                        className="achievement-admin-text-button"
                        disabled={pending}
                        onClick={() =>
                          runAction(() =>
                            setProjectPublicationAction(record.id, "draft"),
                          )
                        }
                        type="button"
                      >
                        Move to draft
                      </button>
                    )}
                    {record.publicationState !== "archived" && (
                      <button
                        className="achievement-admin-text-button"
                        disabled={pending}
                        onClick={() =>
                          runAction(() =>
                            setProjectPublicationAction(record.id, "archived"),
                          )
                        }
                        type="button"
                      >
                        Archive
                      </button>
                    )}
                    <button
                      className="achievement-admin-danger"
                      disabled={pending}
                      onClick={() => handleDelete(record)}
                      type="button"
                    >
                      Delete
                    </button>
                  </div>
                </div>

                <details className="hall-admin-post__editor">
                  <summary>Edit project</summary>
                  <ProjectEditor
                    key={`${record.id}-${record.updatedAt}`}
                    record={record}
                  />
                </details>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
