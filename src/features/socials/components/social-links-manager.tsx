"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FreshMfaConfirmation } from "@/features/auth/components/fresh-mfa-confirmation";
import {
  createSocialLinkAction,
  deleteSocialLinkAction,
  initializeOwnerProfileAction,
  updateSocialLinkAction,
  type SocialLinkActionResult,
} from "@/features/socials/server/actions";
import type {
  AdminSocialLinksData,
  AdminSocialLink,
} from "@/features/socials/server/admin-repository";
import type { SocialLinkVisibility } from "@/features/socials/server/validation";

function actionFeedback(result: SocialLinkActionResult) {
  return {
    success: result.status === "success",
    message: result.message,
  };
}

function copyFormWithCode(formData: FormData, code: string) {
  const result = new FormData();
  formData.forEach((value, key) => result.append(key, value));
  result.set("mfa_code", code);
  return result;
}

function visibilityLabel(visibility: SocialLinkVisibility) {
  return visibility[0]?.toUpperCase() + visibility.slice(1);
}

function unavailableMessage(status: Exclude<AdminSocialLinksData["status"], "ready">) {
  if (status === "profile_missing") {
    return "The existing public identity is not connected to its owner profile record yet.";
  }
  if (status === "unavailable") {
    return "The authenticated Supabase database is unavailable. No social links were changed.";
  }
  return "Social link records could not be loaded. No records were changed.";
}

export function SocialLinksManager({
  data,
}: {
  data: AdminSocialLinksData;
}) {
  const router = useRouter();
  const [creating, startCreate] = useTransition();
  const [createMessage, setCreateMessage] = useState("");
  const [createErrors, setCreateErrors] = useState<
    Partial<Record<"title" | "url" | "visibility", string>>
  >({});
  const [message, setMessage] = useState("");
  const [confirmingInitialization, setConfirmingInitialization] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [confirmingEditId, setConfirmingEditId] = useState("");
  const [pendingEdit, setPendingEdit] = useState<FormData | null>(null);
  const [deletingId, setDeletingId] = useState("");
  const createForm = useRef<HTMLFormElement>(null);
  const createInFlight = useRef(false);

  const submitCreate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (creating || createInFlight.current) return;

    const formData = new FormData(event.currentTarget);
    createInFlight.current = true;
    setCreateMessage("");
    setCreateErrors({});
    startCreate(async () => {
      try {
        const result = await createSocialLinkAction(formData);
        setCreateMessage(result.message);
        setCreateErrors(result.status === "invalid" ? result.fieldErrors ?? {} : {});
        if (result.status === "success") {
          createForm.current?.reset();
          router.refresh();
        }
      } catch {
        setCreateMessage("The social link request could not be completed.");
      } finally {
        createInFlight.current = false;
      }
    });
  };

  const beginEdit = (link: AdminSocialLink) => {
    setMessage("");
    setEditingId(link.id);
    setConfirmingEditId("");
    setPendingEdit(null);
  };

  const requestEditConfirmation = (
    event: FormEvent<HTMLFormElement>,
    id: string,
  ) => {
    event.preventDefault();
    setPendingEdit(new FormData(event.currentTarget));
    setConfirmingEditId(id);
  };

  const confirmEdit = async (id: string, code: string) => {
    if (!pendingEdit) {
      return {
        success: false,
        message: "The edit details are no longer available. Review the form and try again.",
      };
    }

    try {
      const result = await updateSocialLinkAction(
        id,
        copyFormWithCode(pendingEdit, code),
      );
      if (result.status === "success") {
        setMessage(result.message);
        setEditingId("");
        router.refresh();
      }
      return actionFeedback(result);
    } catch {
      return {
        success: false,
        message: "The social link request could not be completed.",
      };
    }
  };

  const confirmDelete = async (id: string, code: string) => {
    try {
      const result = await deleteSocialLinkAction(id, code);
      if (result.status === "success") {
        setMessage(result.message);
        router.refresh();
      }
      return actionFeedback(result);
    } catch {
      return {
        success: false,
        message: "The social link request could not be completed.",
      };
    }
  };

  const confirmInitialization = async (code: string) => {
    try {
      const result = await initializeOwnerProfileAction(code);
      if (result.status === "success") {
        setMessage(result.message);
        router.refresh();
      }
      return actionFeedback(result);
    } catch {
      return {
        success: false,
        message: "Owner profile initialization could not be completed. Check the current profile before retrying.",
      };
    }
  };

  return (
    <section className="admin-panel socials-admin" aria-labelledby="socials-admin-title">
      <header className="admin-panel__heading">
        <p className="page-eyebrow">MODULE / SOCIAL LINKS</p>
        <h2 id="socials-admin-title">Social links</h2>
        <p className="socials-admin__intro">
          Manage the links shown on the public profile. New links are placed after
          the existing links; their configured order is preserved when edited.
        </p>
      </header>

      {message && (
        <p className="achievement-admin-feedback" role="status">
          {message}
        </p>
      )}

      {data.status !== "ready" ? (
        data.status === "profile_missing" ? (
          <div className="socials-admin__unavailable">
            <p role="status">{unavailableMessage(data.status)}</p>
            {!confirmingInitialization ? (
              <button
                className="admin-action-button socials-admin__button"
                onClick={() => setConfirmingInitialization(true)}
                type="button"
              >
                Connect existing profile
              </button>
            ) : (
              <FreshMfaConfirmation
                description="This one-time action uses the existing HerobrineSiva identity. It creates the canonical database row only if missing and associates it with your authenticated owner account. It does not create an account or modify existing social links."
                onCancel={() => setConfirmingInitialization(false)}
                onConfirm={confirmInitialization}
                operation="Connect the existing profile to the owner account"
              />
            )}
          </div>
        ) : (
          <p className="socials-admin__unavailable" role="alert">
            {unavailableMessage(data.status)}
          </p>
        )
      ) : (
        <>
          <section aria-labelledby="socials-add-title" className="socials-admin__section">
            <h3 id="socials-add-title">Add link</h3>
            <form
              className="achievement-admin-form"
              onSubmit={submitCreate}
              ref={createForm}
            >
              <div className="achievement-admin-form__grid">
                <label className="achievement-admin-field">
                  <span>Link title</span>
                  <input
                    aria-invalid={Boolean(createErrors.title)}
                    autoComplete="off"
                    maxLength={160}
                    name="title"
                    required
                    type="text"
                  />
                  {createErrors.title && (
                    <span className="achievement-admin-error">
                      {createErrors.title}
                    </span>
                  )}
                </label>
                <label className="achievement-admin-field">
                  <span>URL</span>
                  <input
                    aria-invalid={Boolean(createErrors.url)}
                    autoComplete="url"
                    maxLength={2048}
                    name="url"
                    placeholder="https://example.com"
                    required
                    type="url"
                  />
                  {createErrors.url && (
                    <span className="achievement-admin-error">
                      {createErrors.url}
                    </span>
                  )}
                </label>
                <label className="achievement-admin-field">
                  <span>Visibility</span>
                  <select
                    aria-invalid={Boolean(createErrors.visibility)}
                    defaultValue="private"
                    name="visibility"
                  >
                    <option value="public">Public</option>
                    <option value="private">Private</option>
                  </select>
                  {createErrors.visibility && (
                    <span className="achievement-admin-error">
                      {createErrors.visibility}
                    </span>
                  )}
                </label>
              </div>
              {createMessage && (
                <p
                  className={
                    createErrors.title || createErrors.url || createErrors.visibility
                      ? "achievement-admin-error"
                      : "achievement-admin-feedback"
                  }
                  role={createErrors.title || createErrors.url || createErrors.visibility ? "alert" : "status"}
                >
                  {createMessage}
                </p>
              )}
              <div className="socials-admin__actions">
                <button
                  className="admin-action-button socials-admin__button"
                  disabled={creating}
                  type="submit"
                >
                  {creating ? "Adding link…" : "Add link"}
                </button>
              </div>
            </form>
          </section>

          <section aria-labelledby="socials-existing-title" className="socials-admin__section">
            <h3 id="socials-existing-title">Existing links</h3>
            {data.links.length === 0 ? (
              <p className="admin-empty-state socials-admin__empty">
                No links yet. Add a link above to make it available on the profile.
              </p>
            ) : (
              <ul className="socials-admin__list">
                {data.links.map((link) => {
                  const editing = editingId === link.id;
                  const confirmingEdit = confirmingEditId === link.id;
                  const confirmingDelete = deletingId === link.id;

                  return (
                    <li className="socials-admin__item" key={link.id}>
                      {editing ? (
                        <form
                          className="socials-admin__edit"
                          onSubmit={(event) =>
                            requestEditConfirmation(event, link.id)
                          }
                        >
                          <fieldset disabled={confirmingEdit}>
                            <legend>Edit link</legend>
                            <div className="achievement-admin-form__grid">
                              <label className="achievement-admin-field">
                                <span>Link title</span>
                                <input
                                  defaultValue={link.label}
                                  maxLength={160}
                                  name="title"
                                  required
                                  type="text"
                                />
                              </label>
                              <label className="achievement-admin-field">
                                <span>URL</span>
                                <input
                                  defaultValue={link.url}
                                  maxLength={2048}
                                  name="url"
                                  required
                                  type="url"
                                />
                              </label>
                              <label className="achievement-admin-field">
                                <span>Visibility</span>
                                <select
                                  defaultValue={link.visibility}
                                  name="visibility"
                                >
                                  <option value="public">Public</option>
                                  {link.visibility === "unlisted" && (
                                    <option value="unlisted">Unlisted</option>
                                  )}
                                  <option value="private">Private</option>
                                </select>
                              </label>
                            </div>
                          </fieldset>
                          <div className="socials-admin__actions">
                            <button
                              className="admin-action-button socials-admin__button"
                              disabled={confirmingEdit}
                              type="submit"
                            >
                              Continue to secure edit
                            </button>
                            <button
                              className="achievement-admin-text-button"
                              onClick={() => {
                                setEditingId("");
                                setConfirmingEditId("");
                                setPendingEdit(null);
                              }}
                              type="button"
                            >
                              Cancel edit
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div className="socials-admin__details">
                          <div>
                            <h4>{link.label}</h4>
                            <p className="socials-admin__url">{link.url}</p>
                          </div>
                          <span className={`socials-admin__visibility socials-admin__visibility--${link.visibility}`}>
                            {visibilityLabel(link.visibility)}
                          </span>
                          <div className="socials-admin__actions">
                            <button
                              className="achievement-admin-text-button"
                              onClick={() => beginEdit(link)}
                              type="button"
                            >
                              Edit
                            </button>
                            <button
                              className="socials-admin__delete"
                              onClick={() => {
                                setMessage("");
                                setDeletingId(link.id);
                              }}
                              type="button"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      )}

                      {confirmingEdit && (
                        <FreshMfaConfirmation
                          description="The link title, URL, and visibility will be updated. Its sort order will remain unchanged."
                          onCancel={() => {
                            setConfirmingEditId("");
                            setPendingEdit(null);
                          }}
                          onConfirm={(code) => confirmEdit(link.id, code)}
                          operation="Edit social link"
                        />
                      )}
                      {confirmingDelete && (
                        <FreshMfaConfirmation
                          description={`This permanently removes “${link.label}” from the identity links table. It does not modify any other profile record.`}
                          onCancel={() => setDeletingId("")}
                          onConfirm={(code) => confirmDelete(link.id, code)}
                          operation="Delete social link"
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </section>
  );
}
