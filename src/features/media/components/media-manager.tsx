"use client";

import Image from "next/image";
import Link from "next/link";
import { useActionState, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { MediaAdminData, MediaAdminRecord } from "@/features/media/server/admin-repository";
import {
  createMediaPreviewAction,
  deleteMediaAction,
  updateMediaMetadataAction,
  uploadMediaAction,
  type MediaActionState,
} from "@/features/media/server/actions";
import { mediaVisibilityStates } from "@/features/media/server/validation";
import type { MediaState, MediaVisibility } from "@/services/storage/server";
import { filterAndSortMedia } from "@/features/media/components/media-filters";
import { MorphingActionButton } from "@/components/ui/morphing-action-button";

const initialActionState: MediaActionState = { status: "idle" };
const mediaStates: readonly MediaState[] = ["pending", "ready", "quarantined"];

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.ceil(bytes / 1024)} KiB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MiB`;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value));
}

function FileTypeBadge({ record }: { record: MediaAdminRecord }) {
  const label = record.media_type === "image" ? "IMAGE" : "PDF";
  return (
    <span aria-hidden="true" className={`media-file-badge media-file-badge--${record.media_type}`}>
      {label}
    </span>
  );
}

function MediaUploadForm({
  onUploadAnother,
}: {
  onUploadAnother: () => void;
}) {
  const [state, action, pending] = useActionState(
    uploadMediaAction,
    initialActionState,
  );
  const fileInput = useRef<HTMLInputElement>(null);

  return (
    <section className="admin-panel media-upload-panel" aria-labelledby="media-upload-title">
      <div className="admin-panel__heading">
        <p className="page-eyebrow">INGEST / NEW FILE</p>
        <h2 id="media-upload-title">Upload media</h2>
        <p className="achievement-admin-hint">
          JPEG, PNG, WebP, or PDF. Maximum 10 MiB. File signatures are checked on the server.
        </p>
      </div>
      <form action={action} className="media-upload-form">
        <label className="achievement-admin-field">
          <span>Choose an image or PDF</span>
          <input
            accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
            aria-invalid={Boolean(state.fieldErrors?.file)}
            disabled={pending || state.status === "success"}
            name="file"
            ref={fileInput}
            required
            type="file"
          />
          {state.fieldErrors?.file && (
            <span className="achievement-admin-error" role="alert">
              {state.fieldErrors.file}
            </span>
          )}
        </label>
        <label className="achievement-admin-field">
          <span>Alternative text</span>
          <input
            aria-invalid={Boolean(state.fieldErrors?.alt_text)}
            disabled={pending || state.status === "success"}
            maxLength={500}
            name="alt_text"
            placeholder="Optional description for accessible previews"
          />
          {state.fieldErrors?.alt_text && (
            <span className="achievement-admin-error" role="alert">
              {state.fieldErrors.alt_text}
            </span>
          )}
        </label>
        <label className="achievement-admin-field">
          <span>Visibility</span>
          <select
            defaultValue="private"
            disabled={pending || state.status === "success"}
            name="visibility"
          >
            {mediaVisibilityStates.map((visibility) => (
              <option key={visibility} value={visibility}>
                {visibility}
              </option>
            ))}
          </select>
          {state.fieldErrors?.visibility && (
            <span className="achievement-admin-error" role="alert">
              {state.fieldErrors.visibility}
            </span>
          )}
        </label>
        {state.message && (
          <p
            className="achievement-admin-feedback"
            role={state.status === "success" ? "status" : "alert"}
          >
            {state.message}
          </p>
        )}
        <div className="achievement-admin-form__actions">
          <MorphingActionButton
            completedLabel="Uploaded ✓"
            disabled={state.status === "success"}
            idleLabel="Upload file"
            processingLabel="Uploading media"
            state={pending ? "processing" : state.status === "success" ? "completed" : "idle"}
            type="submit"
          />
          {state.status === "success" && (
            <button
              className="admin-action-button admin-action-button--ghost"
              onClick={() => {
                if (fileInput.current) fileInput.current.value = "";
                onUploadAnother();
              }}
              type="button"
            >
              Upload another file
            </button>
          )}
        </div>
        <p aria-live="polite" className="admin-visually-hidden" role="status">
          {pending ? "Uploading media" : ""}
        </p>
      </form>
    </section>
  );
}

function MediaMetadataForm({ record }: { record: MediaAdminRecord }) {
  const [state, action, pending] = useActionState(
    updateMediaMetadataAction,
    initialActionState,
  );

  return (
    <form action={action} className="media-metadata-form">
      <input name="id" type="hidden" value={record.id} />
      <label className="achievement-admin-field">
        <span>Alternative text</span>
        <input
          aria-invalid={Boolean(state.fieldErrors?.alt_text)}
          defaultValue={record.alt_text ?? ""}
          maxLength={500}
          name="alt_text"
        />
        {state.fieldErrors?.alt_text && (
          <span className="achievement-admin-error" role="alert">
            {state.fieldErrors.alt_text}
          </span>
        )}
      </label>
      <label className="achievement-admin-field">
        <span>Visibility</span>
        <select
          aria-invalid={Boolean(state.fieldErrors?.visibility)}
          defaultValue={record.visibility}
          name="visibility"
        >
          {mediaVisibilityStates.map((visibility) => (
            <option key={visibility} value={visibility}>
              {visibility}
            </option>
          ))}
        </select>
        {state.fieldErrors?.visibility && (
          <span className="achievement-admin-error" role="alert">
            {state.fieldErrors.visibility}
          </span>
        )}
      </label>
      {state.fieldErrors?.id && (
        <p className="achievement-admin-error" role="alert">
          {state.fieldErrors.id}
        </p>
      )}
      {state.message && (
        <p
          className="achievement-admin-feedback"
          role={state.status === "success" ? "status" : "alert"}
        >
          {state.message}
        </p>
      )}
      <button className="admin-action-button" disabled={pending} type="submit">
        {pending ? "Saving metadata…" : "Save metadata"}
      </button>
    </form>
  );
}

function MediaDetails({ record }: { record: MediaAdminRecord }) {
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewMessage, setPreviewMessage] = useState("");
  const [previewPending, startPreview] = useTransition();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteMessage, setDeleteMessage] = useState("");
  const [deleting, startDelete] = useTransition();
  const router = useRouter();
  const isImage = record.media_type === "image";

  const requestPreview = () => {
    setPreviewMessage("");
    startPreview(async () => {
      const result = await createMediaPreviewAction(record.id);
      if (result.success && result.signedUrl) {
        setPreviewUrl(result.signedUrl);
        setPreviewMessage(result.message);
      } else {
        setPreviewUrl("");
        setPreviewMessage(result.message);
      }
    });
  };

  const confirmDelete = () => {
    setDeleteMessage("");
    startDelete(async () => {
      const result = await deleteMediaAction(record.id);
      setDeleteMessage(result.message);
      setConfirmingDelete(false);
      if (result.success) router.refresh();
    });
  };

  return (
    <details className="media-details">
      <summary>Inspect and manage</summary>
      <div className="media-details__body">
        <dl className="media-metadata-list">
          <div><dt>Record ID</dt><dd>{record.id}</dd></div>
          <div><dt>Stored MIME type</dt><dd>{record.mime_type}</dd></div>
          <div><dt>Media type</dt><dd>{record.media_type}</dd></div>
          <div><dt>File size</dt><dd>{formatBytes(record.byte_size)}</dd></div>
          <div><dt>Uploaded</dt><dd>{formatDate(record.created_at)}</dd></div>
          <div><dt>Last updated</dt><dd>{formatDate(record.updated_at)}</dd></div>
          <div><dt>Storage state</dt><dd>{record.state}</dd></div>
          <div><dt>Visibility</dt><dd>{record.visibility}</dd></div>
        </dl>

        <section aria-labelledby={`media-usages-${record.id}`}>
          <h3 id={`media-usages-${record.id}`}>Linked records</h3>
          {record.usages.length === 0 ? (
            <p className="achievement-admin-hint">Not linked to an achievement, certificate, or project.</p>
          ) : (
            <ul className="media-usage-list">
              {record.usages.map((usage) => (
                <li key={`${usage.kind}-${usage.recordId}`}>
                  <span>{usage.kind}</span>
                  <strong>{usage.title}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby={`media-preview-${record.id}`}>
          <h3 id={`media-preview-${record.id}`}>Private preview</h3>
          {previewUrl && isImage && (
            <Image
              alt={record.alt_text || record.original_filename}
              className="media-preview-image"
              height={480}
              src={previewUrl}
              unoptimized
              width={720}
            />
          )}
          {previewUrl && !isImage && (
            <a
              className="media-preview-link"
              href={previewUrl}
              rel="noopener noreferrer"
              target="_blank"
            >
              Open PDF preview in a new tab
            </a>
          )}
          <div className="achievement-admin-form__actions">
            <button
              className="admin-action-button admin-action-button--ghost"
              disabled={previewPending}
              onClick={requestPreview}
              type="button"
            >
              {previewPending ? "Creating secure preview…" : previewUrl ? "Refresh preview link" : "Create secure preview"}
            </button>
            {previewUrl && (
              <button
                className="achievement-admin-text-button"
                onClick={() => setPreviewUrl("")}
                type="button"
              >
                Clear preview
              </button>
            )}
          </div>
          {previewMessage && (
            <p
              className="achievement-admin-hint"
              role={previewUrl ? "status" : "alert"}
            >
              {previewMessage}
            </p>
          )}
        </section>

        <section aria-labelledby={`media-edit-${record.id}`}>
          <h3 id={`media-edit-${record.id}`}>Editable metadata</h3>
          <MediaMetadataForm key={`${record.id}-${record.updated_at}`} record={record} />
        </section>

        <section aria-labelledby={`media-delete-${record.id}`}>
          <h3 id={`media-delete-${record.id}`}>Delete media</h3>
          {record.usages.length > 0 ? (
            <p className="achievement-admin-hint">
              Deletion is disabled while this file is linked. Remove every listed relationship first.
            </p>
          ) : confirmingDelete ? (
            <div className="media-delete-confirm">
              <p>This permanently deletes the media record and its stored object.</p>
              <div className="achievement-admin-form__actions">
                <button
                  className="achievement-admin-danger"
                  disabled={deleting}
                  onClick={confirmDelete}
                  type="button"
                >
                  {deleting ? "Deleting…" : "Confirm permanent deletion"}
                </button>
                <button
                  className="achievement-admin-text-button"
                  disabled={deleting}
                  onClick={() => setConfirmingDelete(false)}
                  type="button"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              className="achievement-admin-danger"
              onClick={() => setConfirmingDelete(true)}
              type="button"
            >
              Delete file
            </button>
          )}
          {deleteMessage && (
            <p
              className="achievement-admin-feedback"
              role={deleteMessage.startsWith("Media file and") ? "status" : "alert"}
            >
              {deleteMessage}
            </p>
          )}
        </section>
      </div>
    </details>
  );
}

export function MediaManager({
  data,
}: {
  data: Extract<MediaAdminData, { status: "ready" }>;
}) {
  const [search, setSearch] = useState("");
  const [type, setType] = useState<"" | "image" | "document">("");
  const [state, setState] = useState<"" | MediaState>("");
  const [visibility, setVisibility] = useState<"" | MediaVisibility>("");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "filename">("newest");
  const [uploadKey, setUploadKey] = useState(0);

  const records = useMemo(
    () =>
      filterAndSortMedia(data.records, {
        search,
        type,
        state,
        visibility,
        sortBy,
      }),
    [data.records, search, sortBy, state, type, visibility],
  );

  return (
    <div className="admin-dashboard achievement-admin media-library">
      <header className="admin-panel achievement-admin__intro">
        <div className="admin-panel__heading">
          <p className="page-eyebrow">ARCHIVE / ASSETS</p>
          <h2>Media Library</h2>
          <p>One secure archive for image and document assets used across the legacy collection.</p>
        </div>
      </header>

      <MediaUploadForm
        key={uploadKey}
        onUploadAnother={() => setUploadKey((current) => current + 1)}
      />

      <section className="admin-panel" aria-labelledby="media-list-title">
        <div className="admin-panel__heading">
          <p className="page-eyebrow">COLLECTION / {data.records.length} FILES</p>
          <h2 id="media-list-title">Stored media</h2>
        </div>
        <div className="achievement-admin-filters media-library-filters">
          <label>
            <span>Search by filename</span>
            <input
              onChange={(event) => setSearch(event.currentTarget.value)}
              placeholder="Filename"
              type="search"
              value={search}
            />
          </label>
          <label>
            <span>File type</span>
            <select onChange={(event) => setType(event.currentTarget.value as "" | "image" | "document")} value={type}>
              <option value="">All file types</option>
              <option value="image">Images</option>
              <option value="document">Documents</option>
            </select>
          </label>
          <label>
            <span>Storage state</span>
            <select onChange={(event) => setState(event.currentTarget.value as "" | MediaState)} value={state}>
              <option value="">All states</option>
              {mediaStates.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label>
            <span>Visibility</span>
            <select onChange={(event) => setVisibility(event.currentTarget.value as "" | MediaVisibility)} value={visibility}>
              <option value="">All visibility states</option>
              {mediaVisibilityStates.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label>
            <span>Sort by</span>
            <select onChange={(event) => setSortBy(event.currentTarget.value as "newest" | "oldest" | "filename")} value={sortBy}>
              <option value="newest">Upload date, newest</option>
              <option value="oldest">Upload date, oldest</option>
              <option value="filename">Filename</option>
            </select>
          </label>
        </div>

        {data.records.length === 0 ? (
          <div className="admin-empty-state archive-surface" role="status">
            <p>Your media archive is empty.</p>
            <span>Use the upload panel above to add the first real asset.</span>
          </div>
        ) : records.length === 0 ? (
          <div className="admin-empty-state archive-surface" role="status">
            <p>No matching files.</p>
            <span>Adjust the search or filters to widen this library view.</span>
          </div>
        ) : (
          <div className="media-library-grid">
            {records.map((record) => (
              <article className="media-library-card" key={record.id}>
                <div className="media-library-card__heading">
                  <FileTypeBadge record={record} />
                  <div>
                    <h3>{record.original_filename}</h3>
                    <p>{record.mime_type}</p>
                  </div>
                </div>
                <dl className="media-library-card__summary">
                  <div><dt>Size</dt><dd>{formatBytes(record.byte_size)}</dd></div>
                  <div><dt>Uploaded</dt><dd>{formatDate(record.created_at)}</dd></div>
                  <div><dt>State</dt><dd><span className={`media-state-badge media-state-badge--${record.state}`}>{record.state}</span></dd></div>
                  <div><dt>Visibility</dt><dd>{record.visibility}</dd></div>
                  <div><dt>Links</dt><dd>{record.usages.length}</dd></div>
                </dl>
                <MediaDetails record={record} />
              </article>
            ))}
          </div>
        )}
      </section>
      <div className="achievement-admin-bottom-link">
        <Link href="/admin">Return to dashboard</Link>
      </div>
    </div>
  );
}
