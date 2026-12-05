"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { FreshMfaConfirmation } from "@/features/auth/components/fresh-mfa-confirmation";
import {
  certificateFormDefaults,
  certificatePublicationStates,
  certificateVerificationStates,
  certificateVisibilityStates,
  type CertificateFormValues,
} from "@/features/certificates/server/validation";
import type {
  CertificateAdminData,
  CertificateAdminMediaOption,
  CertificateAdminOption,
  CertificateAdminRow,
} from "@/features/certificates/server/admin-repository";
import {
  getCertificateDocumentPreviewAction,
  removeCertificateDocumentAssociationAction,
  saveCertificateAction,
  uploadCertificateDocumentAction,
  deleteCertificateAction,
  type CertificateActionState,
} from "@/features/certificates/server/actions";

const initialActionState: CertificateActionState = { status: "idle" };

function formatDate(date: string | null) {
  if (!date) return "Undated";
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );
}

function formatUpdatedDate(date: string) {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(date));
}

function RelationChoices({
  label,
  name,
  options,
  selected,
}: {
  label: string;
  name: string;
  options: readonly CertificateAdminOption[];
  selected: readonly string[];
}) {
  return (
    <fieldset className="achievement-admin-relations">
      <legend>{label}</legend>
      {options.length === 0 ? <p className="achievement-admin-hint">No records are available to connect yet.</p> : (
        <div className="achievement-admin-relations__options">
          {options.map((option) => (
            <label key={option.id}>
              <input defaultChecked={selected.includes(option.id)} name={name} type="checkbox" value={option.id} />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}

function MediaChoices({ media, documents, selected }: { media: readonly CertificateAdminMediaOption[]; documents: readonly CertificateAdminRow["documents"][number][]; selected: readonly string[] }) {
  const visibleMedia = new Map(media.map((item) => [item.id, item]));
  for (const document of documents) {
    if (document.state !== "ready") {
      visibleMedia.set(document.id, { id: document.id, label: document.filename, state: document.state });
    }
  }
  return (
    <fieldset className="achievement-admin-relations">
      <legend>Certificate media</legend>
      <p className="achievement-admin-hint">Ready media can be linked. Pending or quarantined files appear only when already linked and may be unchecked to remove that relationship.</p>
      {visibleMedia.size === 0 ? <p className="achievement-admin-hint">No ready media is available.</p> : (
        <div className="achievement-admin-relations__options">
          {[...visibleMedia.values()].map((option) => {
            const stale = option.state !== "ready";
            return (
              <label key={option.id}>
                <input defaultChecked={selected.includes(option.id)} name="media_ids" type="checkbox" value={option.id} />
                <span>{option.label}{stale ? ` — ${option.state} (existing link)` : ""}</span>
              </label>
            );
          })}
        </div>
      )}
    </fieldset>
  );
}

function formatBytes(size: number) {
  return size < 1024 * 1024 ? `${Math.ceil(size / 1024)} KiB` : `${(size / 1024 / 1024).toFixed(2)} MiB`;
}

function CertificateDocumentUpload({ record }: { record: CertificateAdminRow }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const localPreviewUrlRef = useRef<string | null>(null);
  const [role, setRole] = useState<"primary" | "evidence">("primary");
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState<{ mediaId: string; url: string; expiresAt: number } | null>(null);
  const [pending, startTransition] = useTransition();
  const [confirmingUpload, setConfirmingUpload] = useState(false);
  const [removingId, setRemovingId] = useState("");

  const setSelectedFile = (nextFile: File | null) => {
    if (localPreviewUrlRef.current) {
      URL.revokeObjectURL(localPreviewUrlRef.current);
      localPreviewUrlRef.current = null;
    }

    setFile(nextFile);
    if (nextFile?.type.startsWith("image/")) {
      const objectUrl = URL.createObjectURL(nextFile);
      localPreviewUrlRef.current = objectUrl;
      setLocalPreview(objectUrl);
    } else {
      setLocalPreview(null);
    }
  };

  useEffect(() => () => {
    if (localPreviewUrlRef.current) URL.revokeObjectURL(localPreviewUrlRef.current);
  }, []);

  const submit = () => {
    if (!file) { setMessage("Select a JPEG, PNG, WebP, or PDF document first."); return; }
    setConfirmingUpload(true);
  };
  const confirmUpload = async (code: string) => {
    if (!file) return { success: false, message: "Select a document first. No changes were made." };
    const data = new FormData();
    data.set("certificate_id", record.id);
    data.set("media_role", role);
    data.set("document", file);
    data.set("mfa_code", code);
    const result = await uploadCertificateDocumentAction(data);
    setMessage(result.message);
    if (result.success) {
      setSelectedFile(null);
      setPreview(null);
      router.refresh();
    }
    return result;
  };
  const requestPreview = (mediaId: string) => startTransition(async () => {
    const result = await getCertificateDocumentPreviewAction(record.id, mediaId);
    if (result.success && result.signedUrl && result.expiresAt) { setPreview({ mediaId, url: result.signedUrl, expiresAt: result.expiresAt }); setMessage(result.message); }
    else setMessage(result.message);
  });
  const remove = (mediaId: string) => setRemovingId(mediaId);
  const confirmRemoval = async (mediaId: string, code: string) => {
    const result = await removeCertificateDocumentAssociationAction(record.id, mediaId, code);
    setMessage(result.message);
    if (result.success) {
      if (preview?.mediaId === mediaId) setPreview(null);
      router.refresh();
    }
    return result;
  };
  return <section className="achievement-admin-relations" aria-labelledby="certificate-documents-title">
    <h3 id="certificate-documents-title">Certificate documents</h3>
    <p className="achievement-admin-hint">Save a new certificate before uploading. Files are validated on the server (JPEG, PNG, WebP, or PDF; 10 MiB maximum).</p>
    <label className="achievement-admin-field"><span>Document role</span><select value={role} onChange={(event) => setRole(event.currentTarget.value as "primary" | "evidence")}><option value="primary">Primary document</option><option value="evidence">Supporting evidence</option></select></label>
    <label className="achievement-admin-field"><span>Choose document</span><input accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => setSelectedFile(event.currentTarget.files?.[0] ?? null)} type="file" /></label>
    {file && <p className="achievement-admin-hint">Selected: {file.name} ({(file.size / 1024 / 1024).toFixed(2)} MiB)</p>}
    {localPreview && <img className="certificate-admin-preview" src={localPreview} alt="Selected certificate document preview" />}
    {file?.type === "application/pdf" && <p className="achievement-admin-hint">PDF selected: {file.name}. It will be available with an accessible viewer after upload.</p>}
    <button className="admin-action-button" disabled={pending} onClick={submit} type="button">Continue to secure {role === "primary" ? "primary document upload" : "evidence upload"}</button>
    {confirmingUpload && <FreshMfaConfirmation description="The document will be uploaded and linked to this certificate." onCancel={() => setConfirmingUpload(false)} onConfirm={confirmUpload} operation={`Upload certificate ${role === "primary" ? "primary document" : "evidence"}`} />}
    {record.documents.length > 0 ? <div className="certificate-admin-documents" aria-live="polite">{record.documents.map((document) => <article className="certificate-admin-document" key={document.id}>
      <p><strong>{document.role === "primary" ? "Primary document" : "Supporting evidence"}</strong>{document.role === "primary" ? " — replacing it retains the prior file as evidence." : ""}</p>
      <p>{document.filename}</p><p>{document.state} · {document.mimeType} · {formatBytes(document.byteSize)}</p>
      <div className="achievement-admin-row-actions"><button className="achievement-admin-text-button" disabled={pending} onClick={() => requestPreview(document.id)} type="button">{preview?.mediaId === document.id ? "Refresh preview" : "Preview"}</button><button className="achievement-admin-text-button" disabled={pending} onClick={() => remove(document.id)} type="button">Remove association</button></div>
      {removingId === document.id && <FreshMfaConfirmation description="Only the certificate-to-media association will be removed. The stored media record and file will remain." onCancel={() => setRemovingId("")} onConfirm={(code) => confirmRemoval(document.id, code)} operation="Remove certificate document association" />}
      {preview?.mediaId === document.id && (document.mimeType === "application/pdf" ? <iframe className="certificate-admin-pdf-preview" title={`${document.filename} admin preview`} src={preview.url} /> : <img className="certificate-admin-preview" src={preview.url} alt={`Admin preview of ${document.filename}`} onError={() => setMessage("This preview URL expired or could not be loaded. Choose Refresh preview to request a new protected URL.")} />)}
      {preview?.mediaId === document.id && <p className="achievement-admin-hint">Preview expires {new Date(preview.expiresAt * 1000).toLocaleTimeString()}.</p>}
    </article>)}</div> : <p className="achievement-admin-hint">No persisted documents are linked to this certificate yet.</p>}
    {message && <p className="achievement-admin-feedback" role="status">{message}</p>}
  </section>;
}

function CertificateEditor({ data, record, onCancel }: { data: Extract<CertificateAdminData, { status: "ready" }>; record?: CertificateAdminRow; onCancel: () => void }) {
  const [state, setState] = useState(initialActionState);
  const [confirming, setConfirming] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const defaults: CertificateFormValues = certificateFormDefaults(record);
  const errors = state.fieldErrors ?? {};

  return (
    <section className="admin-panel achievement-admin-editor" aria-labelledby="certificate-editor-title">
      <div className="admin-panel__heading">
        <p className="page-eyebrow">CREDENTIAL / {record ? "EDIT" : "NEW"}</p>
        <h2 id="certificate-editor-title">{record ? "Revise certificate" : "Add certificate"}</h2>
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
          <label className="achievement-admin-field"><span>Title</span><input aria-invalid={Boolean(errors.title)} defaultValue={defaults.title} maxLength={160} name="title" required />{errors.title && <span className="achievement-admin-error" role="alert">{errors.title}</span>}</label>
          <label className="achievement-admin-field"><span>Public URL slug</span><input aria-invalid={Boolean(errors.slug)} autoCapitalize="none" defaultValue={defaults.slug} maxLength={120} name="slug" required />{errors.slug && <span className="achievement-admin-error" role="alert">{errors.slug}</span>}</label>
          <label className="achievement-admin-field"><span>Issuing organization</span><input aria-invalid={Boolean(errors.issuer)} defaultValue={defaults.issuer} maxLength={160} name="issuer" required />{errors.issuer && <span className="achievement-admin-error" role="alert">{errors.issuer}</span>}</label>
          <label className="achievement-admin-field"><span>Issue date</span><input aria-invalid={Boolean(errors.issued_on)} defaultValue={defaults.issued_on ?? ""} name="issued_on" type="date" />{errors.issued_on && <span className="achievement-admin-error" role="alert">{errors.issued_on}</span>}</label>
          <label className="achievement-admin-field"><span>Verification</span><select defaultValue={defaults.verification} name="verification">{certificateVerificationStates.map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}</select>{errors.verification && <span className="achievement-admin-error" role="alert">{errors.verification}</span>}</label>
          <label className="achievement-admin-field"><span>Visibility</span><select defaultValue={defaults.visibility} name="visibility">{certificateVisibilityStates.map((value) => <option key={value} value={value}>{value}</option>)}</select>{errors.visibility && <span className="achievement-admin-error" role="alert">{errors.visibility}</span>}</label>
          <label className="achievement-admin-field"><span>Publication state</span><select defaultValue={defaults.publication_state} name="publication_state">{certificatePublicationStates.map((value) => <option key={value} value={value}>{value}</option>)}</select>{errors.publication_state && <span className="achievement-admin-error" role="alert">{errors.publication_state}</span>}</label>
          <label className="achievement-admin-field"><span>Sort order</span><input aria-invalid={Boolean(errors.sort_order)} defaultValue={defaults.sort_order} inputMode="numeric" name="sort_order" type="number" />{errors.sort_order && <span className="achievement-admin-error" role="alert">{errors.sort_order}</span>}</label>
          <label className="achievement-admin-field achievement-admin-field--wide"><span>Description</span><textarea aria-invalid={Boolean(errors.description)} defaultValue={defaults.description} maxLength={10000} name="description" required rows={6} />{errors.description && <span className="achievement-admin-error" role="alert">{errors.description}</span>}</label>
          <label className="achievement-admin-field"><span>Credential reference <em>(private)</em></span><input aria-invalid={Boolean(errors.credential_reference)} defaultValue={defaults.credential_reference ?? ""} maxLength={255} name="credential_reference" />{errors.credential_reference && <span className="achievement-admin-error" role="alert">{errors.credential_reference}</span>}</label>
          <label className="achievement-admin-field"><span>Private notes</span><textarea aria-invalid={Boolean(errors.private_notes)} defaultValue={defaults.private_notes ?? ""} maxLength={5000} name="private_notes" rows={3} />{errors.private_notes && <span className="achievement-admin-error" role="alert">{errors.private_notes}</span>}</label>
        </div>
        <label className="achievement-admin-featured"><input defaultChecked={defaults.featured} name="featured" type="checkbox" /><span>Feature this verified public published record</span></label>
        {errors.featured && <p className="achievement-admin-error" role="alert">{errors.featured}</p>}
        {errors.id && <p className="achievement-admin-error" role="alert">{errors.id}</p>}
        <div className="achievement-admin-relations-grid">
          <RelationChoices label="Related achievements" name="achievement_ids" options={data.achievements} selected={defaults.achievement_ids} />
          <RelationChoices label="Related skills" name="skill_ids" options={data.skills} selected={defaults.skill_ids} />
          <RelationChoices label="Related projects" name="project_ids" options={data.projects} selected={defaults.project_ids} />
          <MediaChoices media={data.media} documents={record?.documents ?? []} selected={defaults.media_ids} />
        </div>
        {record ? <CertificateDocumentUpload record={record} /> : <p className="achievement-admin-hint">Save this new certificate first, then upload its primary document or supporting evidence.</p>}
        {state.message && !confirming && <p className="achievement-admin-feedback" role={state.status === "success" ? "status" : "alert"}>{state.message}</p>}
        <div className="achievement-admin-form__actions"><button className="admin-action-button" type="submit">Continue to secure save</button><button className="admin-action-button admin-action-button--ghost" onClick={onCancel} type="button">Cancel</button></div>
      </form>
      {confirming && <FreshMfaConfirmation description="The certificate, private metadata, and selected relationships will be saved." onCancel={() => setConfirming(false)} onConfirm={async (code) => {
        const form = formRef.current;
        if (!form) return { success: false, message: "The certificate form is unavailable. No changes were made." };
        const formData = new FormData(form);
        formData.set("mfa_code", code);
        const nextState = await saveCertificateAction(state, formData);
        setState(nextState);
        if (nextState.status === "success") onCancel();
        return { success: nextState.status === "success", message: nextState.message ?? "The certificate could not be saved." };
      }} operation={record ? "Update certificate" : "Create certificate"} />}
    </section>
  );
}

export function CertificateManager({ data, initialEditId }: { data: Extract<CertificateAdminData, { status: "ready" }>; initialEditId?: string }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("updated");
  const [editingId, setEditingId] = useState(initialEditId ?? "");
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [deleteMessage, setDeleteMessage] = useState("");
  const router = useRouter();
  const records = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return [...data.records].filter((record) => !query || `${record.title} ${record.issuer} ${record.slug}`.toLocaleLowerCase().includes(query)).filter((record) => filter === "all" || record.verification === filter || record.visibility === filter || record.publication_state === filter || (filter === "featured" && record.featured)).sort((left, right) => sort === "title" ? left.title.localeCompare(right.title) : sort === "issued" ? (right.issued_on ?? "").localeCompare(left.issued_on ?? "") : right.updated_at.localeCompare(left.updated_at));
  }, [data.records, filter, search, sort]);
  const editRecord = data.records.find((record) => record.id === editingId);
  const closeEditor = () => { setCreating(false); setEditingId(""); router.refresh(); };
  const confirmDelete = async (record: CertificateAdminRow, code: string) => {
    const result = await deleteCertificateAction(record.id, code);
    if (result.status === "success") {
      setDeleteMessage(result.message ?? "Certificate deleted.");
      router.refresh();
    }
    return {
      success: result.status === "success",
      message: result.message ?? "The certificate could not be deleted.",
    };
  };

  return (
    <div className="admin-dashboard achievement-admin">
      <header className="admin-panel achievement-admin__intro">
        <div className="admin-panel__heading">
          <p className="page-eyebrow">ARCHIVE / CREDENTIALS</p>
          <h2>Certificate records</h2>
          <p>Preserve verified credentials, private references, and their evidence links.</p>
        </div>
        <button
          className="admin-action-button"
          onClick={() => {
            setEditingId("");
            setCreating(true);
          }}
          type="button"
        >
          Add certificate
        </button>
      </header>
      {creating || editRecord ? (
        <CertificateEditor data={data} onCancel={closeEditor} record={editRecord} />
      ) : (
        <section className="admin-panel" aria-labelledby="certificate-list-title">
          <div className="admin-panel__heading">
            <p className="page-eyebrow">COLLECTION / {data.records.length} RECORDS</p>
            <h2 id="certificate-list-title">Credential archive</h2>
          </div>
          {deleteMessage && (
            <p className="achievement-admin-feedback" role="status">
              {deleteMessage}
            </p>
          )}
          <div className="achievement-admin-filters">
            <label>
              <span>Search records</span>
              <input
                onChange={(event) => setSearch(event.currentTarget.value)}
                placeholder="Title, issuer, slug"
                type="search"
                value={search}
              />
            </label>
            <label>
              <span>Filter</span>
              <select
                onChange={(event) => setFilter(event.currentTarget.value)}
                value={filter}
              >
                <option value="all">All records</option>
                <option value="draft">Draft</option>
                <option value="pending_verification">Pending verification</option>
                <option value="verified">Verified</option>
                <option value="private">Private</option>
                <option value="unlisted">Unlisted</option>
                <option value="public">Public</option>
                <option value="published">Published</option>
                <option value="archived">Archived</option>
                <option value="featured">Featured</option>
              </select>
            </label>
            <label>
              <span>Sort by</span>
              <select
                onChange={(event) => setSort(event.currentTarget.value)}
                value={sort}
              >
                <option value="updated">Recently updated</option>
                <option value="title">Title</option>
                <option value="issued">Issue date</option>
              </select>
            </label>
          </div>
          {data.records.length === 0 ? (
            <div className="admin-empty-state archive-surface" role="status">
              <p>No certificate records yet.</p>
              <span>Create the first real credential when you are ready. No sample content is added.</span>
            </div>
          ) : records.length === 0 ? (
            <div className="admin-empty-state archive-surface" role="status">
              <p>No matching certificates.</p>
              <span>Adjust the search or filter to widen the archive view.</span>
            </div>
          ) : (
            <div className="achievement-admin-table-wrap">
              <table className="achievement-admin-table">
                <thead>
                  <tr>
                    <th scope="col">Certificate</th>
                    <th scope="col">Issued</th>
                    <th scope="col">State</th>
                    <th scope="col">Updated</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((record) => (
                    <tr key={record.id}>
                      <th scope="row">
                        <span className="achievement-admin-table__title">{record.title}</span>
                        <span className="achievement-admin-table__slug">{record.issuer} / {record.slug}</span>
                      </th>
                      <td>{formatDate(record.issued_on)}</td>
                      <td>
                        <span className="achievement-admin-status">
                          {record.verification.replaceAll("_", " ")} / {record.visibility} / {record.publication_state}
                          {record.featured ? " / featured" : ""}
                        </span>
                      </td>
                      <td>{formatUpdatedDate(record.updated_at)}</td>
                      <td>
                        <div className="achievement-admin-row-actions">
                          <details className="achievement-admin-view">
                            <summary>View</summary>
                            <div className="achievement-admin-view__record">
                              <dl>
                                <div><dt>Sort order</dt><dd>{record.sort_order}</dd></div>
                                <div><dt>Connections</dt><dd>{record.achievement_ids.length} achievements, {record.skill_ids.length} skills, {record.project_ids.length} projects, {record.media_ids.length} media</dd></div>
                              </dl>
                              <h3>Description</h3>
                              <p>{record.description}</p>
                            </div>
                          </details>
                          <button
                            className="achievement-admin-text-button"
                            onClick={() => {
                              setCreating(false);
                              setEditingId(record.id);
                            }}
                            type="button"
                          >
                            Edit
                          </button>
                          <button
                            aria-label={`Delete ${record.title}`}
                            className="achievement-admin-danger"
                            onClick={() => {
                              setDeleteMessage("");
                              setDeletingId(record.id);
                            }}
                            type="button"
                          >
                            Delete
                          </button>
                        </div>
                        {deletingId === record.id && (
                          <FreshMfaConfirmation
                            description="The certificate and its private metadata and association rows will be removed. Linked achievements, skills, projects, and media files remain. Certificates referenced by timeline entries cannot be deleted."
                            onCancel={() => setDeletingId("")}
                            onConfirm={(code) => confirmDelete(record, code)}
                            operation="Delete certificate"
                          />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
