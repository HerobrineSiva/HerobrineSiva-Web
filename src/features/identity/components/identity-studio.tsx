"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  MorphingActionButton,
  type MorphingActionState,
} from "@/components/ui/morphing-action-button";
import { FreshMfaConfirmation } from "@/features/auth/components/fresh-mfa-confirmation";
import {
  ARCHIVE_COLOR_PRESETS,
  createDefaultProfileStudioConfig,
  profileAlignments,
  profileBackgroundModes,
  profileBorderStyles,
  profileFontFamilies,
  profileFontWeights,
  profileNamePlacements,
  profileShadowPresets,
  type ProfileAlignment,
  type ProfileAppearanceSettings,
  type ProfileBackgroundMode,
  type ProfileBorderStyle,
  type ProfileFontFamily,
  type ProfileFontWeight,
  type ProfileIdentityContent,
  type ProfileNamePlacement,
  type ProfileSectionId,
  type ProfileSectionLayout,
  type ProfileShadowPreset,
  type ProfileStudioConfig,
  type ProfileTypographySettings,
} from "@/features/identity/config";
import { AvatarCropUploader } from "@/features/identity/components/avatar-crop-uploader";
import { LayoutEditor } from "@/features/identity/components/layout-editor";
import {
  discardIdentityDraftAction,
  publishIdentityStudioAction,
  removeDraftAvatarAction,
  saveIdentityDraftAction,
  uploadProfileAvatarAction,
} from "@/features/identity/server/actions";
import type {
  AvatarMediaPreview,
  IdentityStudioData,
  IdentityStudioReadyData,
} from "@/features/identity/server/admin-repository";
import { serializeStudioConfigForCompare } from "@/features/identity/validation";
import { ProfileView } from "@/features/profile/components/profile-view";
import { initializeOwnerProfileAction } from "@/features/socials/server/actions";

type StudioTab =
  | "identity"
  | "avatar"
  | "typography"
  | "appearance"
  | "layout";

const STUDIO_TABS: readonly { id: StudioTab; label: string }[] = [
  { id: "identity", label: "Identity" },
  { id: "avatar", label: "Profile Picture" },
  { id: "typography", label: "Typography" },
  { id: "appearance", label: "Appearance" },
  { id: "layout", label: "Layout" },
];

const MAX_HISTORY = 40;

function unavailableStatusMessage(
  status: Exclude<IdentityStudioData["status"], "ready">,
): string {
  switch (status) {
    case "forbidden":
      return "Only the authenticated profile owner can access Identity Studio.";
    case "profile_missing":
      return "The existing public identity is not connected to its owner profile record yet.";
    case "migration_missing":
      return "Identity Studio storage table is not installed in the database yet. Apply the Identity Studio migration before saving or publishing.";
    case "unavailable":
      return "The authenticated Supabase database is unavailable. No changes were made.";
    default:
      return "Identity Studio data could not be loaded. No records were changed.";
  }
}

function ColorControl({
  label,
  value,
  error,
  onChange,
}: {
  label: string;
  value: string;
  error?: string;
  onChange: (nextColor: string) => void;
}) {
  return (
    <div className="achievement-admin-field">
      <span>{label}</span>
      <div className="identity-studio__color-row">
        <input
          aria-label={`${label} color picker`}
          className="identity-studio__color-picker"
          onChange={(event) => onChange(event.target.value)}
          type="color"
          value={value}
        />
        <input
          aria-label={`${label} hex value`}
          aria-invalid={Boolean(error)}
          maxLength={7}
          onChange={(event) => onChange(event.target.value)}
          pattern="^#[0-9a-fA-F]{6}$"
          type="text"
          value={value}
        />
      </div>
      <div className="identity-studio__swatches">
        {ARCHIVE_COLOR_PRESETS.map((preset) => (
          <button
            aria-label={`${label}: ${preset.label}`}
            className="identity-studio__swatch"
            key={`${label}-${preset.value}`}
            onClick={() => onChange(preset.value)}
            style={{ backgroundColor: preset.value }}
            title={`${preset.label} (${preset.value})`}
            type="button"
          />
        ))}
      </div>
      {error && <span className="achievement-admin-error">{error}</span>}
    </div>
  );
}

function ReadyIdentityStudio({ data }: { data: IdentityStudioReadyData }) {
  const router = useRouter();
  const [saving, startSave] = useTransition();

  const [history, setHistory] = useState<{
    past: ProfileStudioConfig[];
    present: ProfileStudioConfig;
    future: ProfileStudioConfig[];
  }>({
    past: [],
    present: data.draftConfig,
    future: [],
  });

  const [savedServerConfig, setSavedServerConfig] = useState<ProfileStudioConfig>(
    data.draftConfig,
  );
  const [publishedConfig, setPublishedConfig] = useState<ProfileStudioConfig | null>(
    data.publishedConfig,
  );
  const [draftAvatar, setDraftAvatar] = useState<AvatarMediaPreview | null>(
    data.draftAvatar,
  );
  const [publishedAvatar, setPublishedAvatar] =
    useState<AvatarMediaPreview | null>(data.publishedAvatar);
  const [draftVersion, setDraftVersion] = useState<number>(data.draftVersion);
  const [publishedVersion, setPublishedVersion] = useState<number>(
    data.publishedVersion,
  );
  const [publishedAt, setPublishedAt] = useState<string | null>(data.publishedAt);

  const [activeTab, setActiveTab] = useState<StudioTab>("identity");
  const [previewViewport, setPreviewViewport] = useState<"desktop" | "mobile">(
    "desktop",
  );
  const [selectedSectionId, setSelectedSectionId] =
    useState<ProfileSectionId>("hero");
  const [feedback, setFeedback] = useState<{
    kind: "success" | "error" | "info";
    text: string;
  } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [confirmingPublish, setConfirmingPublish] = useState(false);
  const [saveState, setSaveState] = useState<MorphingActionState>("idle");

  useEffect(() => {
    if (saveState !== "completed") return;
    const timeout = window.setTimeout(() => {
      setSaveState("idle");
    }, 2000);
    return () => window.clearTimeout(timeout);
  }, [saveState]);

  const draftConfig = history.present;

  const commitLocalConfig = useCallback(
    (updater: (current: ProfileStudioConfig) => ProfileStudioConfig) => {
      setHistory((prev) => {
        const next = updater(prev.present);
        if (
          serializeStudioConfigForCompare(next) ===
          serializeStudioConfigForCompare(prev.present)
        ) {
          return prev;
        }
        return {
          past: [...prev.past.slice(-(MAX_HISTORY - 1)), prev.present],
          present: next,
          future: [],
        };
      });
    },
    [],
  );

  const undo = () => {
    setHistory((prev) => {
      if (prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1]!;
      return {
        past: prev.past.slice(0, -1),
        present: previous,
        future: [prev.present, ...prev.future],
      };
    });
  };

  const redo = () => {
    setHistory((prev) => {
      if (prev.future.length === 0) return prev;
      const next = prev.future[0]!;
      return {
        past: [...prev.past, prev.present],
        present: next,
        future: prev.future.slice(1),
      };
    });
  };

  const updateIdentity = (patch: Partial<ProfileIdentityContent>) => {
    commitLocalConfig((current) => ({
      ...current,
      identity: { ...current.identity, ...patch },
    }));
  };

  const updateTypography = (patch: Partial<ProfileTypographySettings>) => {
    commitLocalConfig((current) => ({
      ...current,
      typography: { ...current.typography, ...patch },
    }));
  };

  const updateAppearance = (patch: Partial<ProfileAppearanceSettings>) => {
    commitLocalConfig((current) => ({
      ...current,
      appearance: { ...current.appearance, ...patch },
    }));
  };

  const updateViewportSections = (
    viewport: "desktop" | "mobile",
    nextSections: ProfileSectionLayout[],
  ) => {
    commitLocalConfig((current) => ({
      ...current,
      layout: {
        ...current.layout,
        [viewport]: { sections: nextSections },
      },
    }));
  };

  const hasUnsavedEditorChanges = useMemo(
    () =>
      serializeStudioConfigForCompare(draftConfig) !==
      serializeStudioConfigForCompare(savedServerConfig),
    [draftConfig, savedServerConfig],
  );

  const hasUnpublishedChanges = useMemo(() => {
    const avatarDiffers =
      (draftAvatar?.mediaId ?? null) !== (publishedAvatar?.mediaId ?? null);
    if (avatarDiffers) return true;
    if (!publishedConfig) {
      return (
        draftVersion > 0 ||
        serializeStudioConfigForCompare(draftConfig) !==
          serializeStudioConfigForCompare(createDefaultProfileStudioConfig())
      );
    }
    return (
      serializeStudioConfigForCompare(draftConfig) !==
      serializeStudioConfigForCompare(publishedConfig)
    );
  }, [draftAvatar, publishedAvatar, publishedConfig, draftVersion, draftConfig]);

  const handleSaveDraft = () => {
    setFieldErrors({});
    setFeedback(null);
    setSaveState("processing");
    startSave(async () => {
      const submittedConfig = draftConfig;
      try {
        const result = await saveIdentityDraftAction(
          submittedConfig,
          draftVersion,
        );
        if (result.status === "success" && result.config) {
          setSavedServerConfig(result.config);
          setHistory((prev) =>
            serializeStudioConfigForCompare(prev.present) ===
            serializeStudioConfigForCompare(submittedConfig)
              ? { ...prev, present: result.config! }
              : prev,
          );
          if (typeof result.draftVersion === "number") {
            setDraftVersion(result.draftVersion);
          }
          setSaveState("completed");
          setFeedback({ kind: "success", text: result.message });
          router.refresh();
        } else {
          setSaveState("idle");
          setFieldErrors(
            result.status === "invalid" ? (result.fieldErrors ?? {}) : {},
          );
          setFeedback({ kind: "error", text: result.message });
        }
      } catch {
        setSaveState("idle");
        setFeedback({
          kind: "error",
          text: "Draft could not be saved because the request failed. Your editor changes are still available; retry saving.",
        });
      }
    });
  };

  const handleUploadAvatar = async (
    file: File,
    altText: string,
  ): Promise<boolean> => {
    setFeedback(null);
    const formData = new FormData();
    formData.set("file", file);
    formData.set("alt_text", altText);
    formData.set("expected_draft_version", String(draftVersion));

    try {
      const result = await uploadProfileAvatarAction(formData);
      if (result.status === "success") {
        if (typeof result.draftVersion === "number") {
          setDraftVersion(result.draftVersion);
        }
        if (result.avatar !== undefined) {
          setDraftAvatar(result.avatar);
        }
        setFeedback({ kind: "success", text: result.message });
        router.refresh();
        return true;
      }
      setFeedback({ kind: "error", text: result.message });
    } catch {
      setFeedback({
        kind: "error",
        text: "The image upload request failed. Your selected image is still available; retry the upload.",
      });
    }
    return false;
  };

  const handleRemoveDraftAvatar = async () => {
    setFeedback(null);
    try {
      const result = await removeDraftAvatarAction(draftVersion);
      if (result.status === "success") {
        if (typeof result.draftVersion === "number") {
          setDraftVersion(result.draftVersion);
        }
        setDraftAvatar(null);
        setFeedback({ kind: "success", text: result.message });
        router.refresh();
      } else {
        setFeedback({ kind: "error", text: result.message });
      }
    } catch {
      setFeedback({
        kind: "error",
        text: "The image could not be removed because the request failed. Retry without leaving the page.",
      });
    }
  };

  const handleDiscardDraft = () => {
    setFieldErrors({});
    setFeedback(null);
    const submittedConfig = draftConfig;
    startSave(async () => {
      try {
        const result = await discardIdentityDraftAction(draftVersion);
        if (result.status === "success") {
          const nextConfig =
            result.config ??
            publishedConfig ??
            createDefaultProfileStudioConfig({
              displayName: submittedConfig.identity.displayName,
              biography: submittedConfig.identity.biography,
            });
          setHistory((prev) =>
            serializeStudioConfigForCompare(prev.present) ===
            serializeStudioConfigForCompare(submittedConfig)
              ? { past: [], present: nextConfig, future: [] }
              : prev,
          );
          setSavedServerConfig(nextConfig);
          if (typeof result.draftVersion === "number") {
            setDraftVersion(result.draftVersion);
          }
          if (result.avatar !== undefined) {
            setDraftAvatar(result.avatar);
          }
          setFeedback({ kind: "info", text: result.message });
          router.refresh();
        } else {
          setFeedback({ kind: "error", text: result.message });
        }
      } catch {
        setFeedback({
          kind: "error",
          text: "The draft could not be reset because the request failed. Your editor changes are still available.",
        });
      }
    });
  };

  const confirmPublish = async (code: string) => {
    setFieldErrors({});
    const submittedConfig = draftConfig;
    const submittedAvatar = draftAvatar;
    try {
      const result = await publishIdentityStudioAction(
        code,
        submittedConfig,
        draftVersion,
      );
      if (result.status === "success" && result.config) {
        setSavedServerConfig(result.config);
        setPublishedConfig(result.config);
        setPublishedAvatar(submittedAvatar);
        setHistory((prev) =>
          serializeStudioConfigForCompare(prev.present) ===
          serializeStudioConfigForCompare(submittedConfig)
            ? { ...prev, present: result.config! }
            : prev,
        );
        if (typeof result.draftVersion === "number") {
          setDraftVersion(result.draftVersion);
        }
        if (typeof result.publishedVersion === "number") {
          setPublishedVersion(result.publishedVersion);
        }
        if (result.publishedAt !== undefined) {
          setPublishedAt(result.publishedAt);
        }
        setFeedback({ kind: "success", text: result.message });
        router.refresh();
        return { success: true, message: result.message };
      }

      if (result.status === "invalid") {
        setFieldErrors(result.fieldErrors ?? {});
      }
      setFeedback({ kind: "error", text: result.message });
      return { success: false, message: result.message };
    } catch {
      const message =
        "Publication could not be completed because the request failed. Nothing was reported as published; retry when the connection is restored.";
      setFeedback({ kind: "error", text: message });
      return { success: false, message };
    }
  };

  const heroSection = draftConfig.layout[previewViewport].sections.find(
    (s) => s.id === "hero",
  );

  return (
    <section
      aria-labelledby="identity-studio-title"
      className="admin-panel identity-studio"
    >
      <header className="identity-studio__topbar archive-surface">
        <div>
          <p className="page-eyebrow">
            MODULE / IDENTITY STUDIO · SLUG: {data.slug}
          </p>
          <h2 id="identity-studio-title">Visual Identity Studio</h2>
          <div className="identity-studio__status-row">
            <span
              className={`admin-status-badge admin-status-badge--small${
                hasUnpublishedChanges ? " identity-studio__badge--draft" : ""
              }`}
            >
              {hasUnpublishedChanges
                ? "Unpublished changes"
                : "Published & in sync"}
            </span>
            {hasUnsavedEditorChanges && (
              <span className="identity-studio__unsaved-note">
                Unsaved editor edits
              </span>
            )}
            <span className="identity-studio__version-meta">
              Draft v{draftVersion} · Published v{publishedVersion}
              {publishedAt
                ? ` · Last published ${new Date(publishedAt).toLocaleString()}`
                : ""}
            </span>
          </div>
        </div>

        <div className="identity-studio__toolbar-actions">
          <button
            className="achievement-admin-text-button"
            disabled={history.past.length === 0 || saving}
            onClick={undo}
            type="button"
          >
            Undo
          </button>
          <button
            className="achievement-admin-text-button"
            disabled={history.future.length === 0 || saving}
            onClick={redo}
            type="button"
          >
            Redo
          </button>
          <button
            className="achievement-admin-text-button"
            disabled={saving || !hasUnpublishedChanges}
            onClick={handleDiscardDraft}
            type="button"
          >
            Reset to published
          </button>
          <MorphingActionButton
            completedLabel="Saved ✓"
            disabled={saving}
            idleLabel="Save draft"
            onClick={handleSaveDraft}
            processingLabel="Saving draft"
            state={saving ? "processing" : saveState}
            variant="ghost"
          />
          <button
            className="admin-action-button"
            disabled={saving || confirmingPublish}
            onClick={() => setConfirmingPublish(true)}
            type="button"
          >
            Publish to /profile
          </button>
        </div>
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

      {confirmingPublish && (
        <FreshMfaConfirmation
          confirmCompletedLabel="Published ✓"
          description="Publishing updates the live public /profile page, promotes any draft profile picture to public visibility, and records a new published version. Confirm with a fresh 6-digit TOTP code."
          onCancel={() => setConfirmingPublish(false)}
          onConfirm={confirmPublish}
          operation="Publish Identity Studio changes to /profile"
        />
      )}

      <div className="identity-studio__workspace">
        <div className="identity-studio__controls">
          <nav
            aria-label="Identity Studio sections"
            className="identity-studio__tabs"
          >
            {STUDIO_TABS.map((tab) => (
              <button
                aria-selected={activeTab === tab.id}
                className={`identity-studio__tab${
                  activeTab === tab.id ? " is-active" : ""
                }`}
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                role="tab"
                type="button"
              >
                {tab.label}
              </button>
            ))}
          </nav>

          {activeTab === "identity" && (
            <div className="identity-studio__panel-group" key={activeTab}>
              <div className="identity-studio__subcard archive-surface">
                <h3>Identity details</h3>
                <p className="achievement-admin-hint">
                  Canonical slug <code>{data.slug}</code> and owner association remain
                  immutable when changing your display name. Social links are managed in{" "}
                  <Link href="/admin/socials">/admin/socials</Link>.
                </p>

                <div className="identity-studio__field-grid">
                  <label className="achievement-admin-field">
                    <span>Display name</span>
                    <input
                      aria-invalid={Boolean(fieldErrors.displayName)}
                      maxLength={80}
                      onChange={(event) =>
                        updateIdentity({ displayName: event.target.value })
                      }
                      required
                      type="text"
                      value={draftConfig.identity.displayName}
                    />
                    {fieldErrors.displayName && (
                      <span className="achievement-admin-error">
                        {fieldErrors.displayName}
                      </span>
                    )}
                  </label>

                  <label className="achievement-admin-field">
                    <span>Official name</span>
                    <input
                      aria-invalid={Boolean(fieldErrors.officialName)}
                      maxLength={120}
                      onChange={(event) =>
                        updateIdentity({ officialName: event.target.value })
                      }
                      type="text"
                      value={draftConfig.identity.officialName}
                    />
                  </label>

                  <label className="achievement-admin-field">
                    <span>Professional title</span>
                    <input
                      aria-invalid={Boolean(fieldErrors.professionalTitle)}
                      maxLength={120}
                      onChange={(event) =>
                        updateIdentity({ professionalTitle: event.target.value })
                      }
                      type="text"
                      value={draftConfig.identity.professionalTitle}
                    />
                  </label>

                  <label className="achievement-admin-field">
                    <span>Location</span>
                    <input
                      aria-invalid={Boolean(fieldErrors.location)}
                      maxLength={120}
                      onChange={(event) =>
                        updateIdentity({ location: event.target.value })
                      }
                      placeholder="Optional (e.g. Chennai, India)"
                      type="text"
                      value={draftConfig.identity.location}
                    />
                  </label>
                </div>

                <label className="achievement-admin-field">
                  <span>Short introduction (Hero statement)</span>
                  <textarea
                    maxLength={280}
                    onChange={(event) =>
                      updateIdentity({ shortIntroduction: event.target.value })
                    }
                    rows={2}
                    value={draftConfig.identity.shortIntroduction}
                  />
                </label>

                <label className="achievement-admin-field">
                  <span>Biography (Overview · About)</span>
                  <textarea
                    maxLength={2000}
                    onChange={(event) =>
                      updateIdentity({ biography: event.target.value })
                    }
                    placeholder="Document your background, focus, and archive mission."
                    rows={4}
                    value={draftConfig.identity.biography}
                  />
                </label>

                <label className="achievement-admin-field">
                  <span>Current learning direction</span>
                  <textarea
                    maxLength={500}
                    onChange={(event) =>
                      updateIdentity({ learningDirection: event.target.value })
                    }
                    placeholder="Document your active learning priorities."
                    rows={3}
                    value={draftConfig.identity.learningDirection}
                  />
                </label>

                <label className="achievement-admin-field">
                  <span>Personal philosophy statement</span>
                  <textarea
                    maxLength={320}
                    onChange={(event) =>
                      updateIdentity({ missionStatement: event.target.value })
                    }
                    rows={3}
                    value={draftConfig.identity.missionStatement}
                  />
                </label>
              </div>
            </div>
          )}

          {activeTab === "avatar" && (
            <AvatarCropUploader
              appearance={draftConfig.appearance}
              busy={saving}
              draftAvatar={draftAvatar}
              identity={draftConfig.identity}
              onRemoveDraftAvatar={handleRemoveDraftAvatar}
              onUpdateAppearance={updateAppearance}
              onUpdateIdentity={updateIdentity}
              onUploadFile={handleUploadAvatar}
              publishedAvatar={publishedAvatar}
            />
          )}

          {activeTab === "typography" && (
            <div className="identity-studio__panel-group" key={activeTab}>
              <div className="identity-studio__subcard archive-surface">
                <h3>Typography &amp; color tokens</h3>
                <div className="identity-studio__field-grid">
                  <label className="achievement-admin-field">
                    <span>Font family</span>
                    <select
                      onChange={(event) =>
                        updateTypography({
                          fontFamily: event.target.value as ProfileFontFamily,
                        })
                      }
                      value={draftConfig.typography.fontFamily}
                    >
                      {profileFontFamilies.map((family) => (
                        <option key={family} value={family}>
                          {family[0]!.toUpperCase() + family.slice(1)}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="achievement-admin-field">
                    <span>Font weight</span>
                    <select
                      onChange={(event) =>
                        updateTypography({
                          fontWeight: Number(
                            event.target.value,
                          ) as ProfileFontWeight,
                        })
                      }
                      value={draftConfig.typography.fontWeight}
                    >
                      {profileFontWeights.map((weight) => (
                        <option key={weight} value={weight}>
                          {weight}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="achievement-admin-field">
                    <span>
                      Heading size ({draftConfig.typography.headingSizePx}px)
                    </span>
                    <input
                      max={84}
                      min={40}
                      onChange={(event) =>
                        updateTypography({
                          headingSizePx: Number(event.target.value),
                        })
                      }
                      type="range"
                      value={draftConfig.typography.headingSizePx}
                    />
                  </label>

                  <label className="achievement-admin-field">
                    <span>
                      Body size ({draftConfig.typography.bodySizePx}px)
                    </span>
                    <input
                      max={20}
                      min={13}
                      onChange={(event) =>
                        updateTypography({
                          bodySizePx: Number(event.target.value),
                        })
                      }
                      type="range"
                      value={draftConfig.typography.bodySizePx}
                    />
                  </label>

                  <label className="achievement-admin-field">
                    <span>
                      Line height ({draftConfig.typography.lineHeight.toFixed(2)})
                    </span>
                    <input
                      max={2}
                      min={1.2}
                      step={0.05}
                      onChange={(event) =>
                        updateTypography({
                          lineHeight: Number(event.target.value),
                        })
                      }
                      type="range"
                      value={draftConfig.typography.lineHeight}
                    />
                  </label>

                  <label className="achievement-admin-field">
                    <span>
                      Letter spacing (
                      {draftConfig.typography.letterSpacingEm.toFixed(2)}em)
                    </span>
                    <input
                      max={0.16}
                      min={-0.03}
                      step={0.01}
                      onChange={(event) =>
                        updateTypography({
                          letterSpacingEm: Number(event.target.value),
                        })
                      }
                      type="range"
                      value={draftConfig.typography.letterSpacingEm}
                    />
                  </label>

                  <label className="achievement-admin-field">
                    <span>Global text alignment</span>
                    <select
                      onChange={(event) =>
                        updateTypography({
                          textAlign: event.target.value as ProfileAlignment,
                        })
                      }
                      value={draftConfig.typography.textAlign}
                    >
                      {profileAlignments.map((alignment) => (
                        <option key={alignment} value={alignment}>
                          {alignment[0]!.toUpperCase() + alignment.slice(1)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="identity-studio__field-grid">
                  <ColorControl
                    error={fieldErrors.textColor}
                    label="Primary text color"
                    onChange={(textColor) => updateTypography({ textColor })}
                    value={draftConfig.typography.textColor}
                  />
                  <ColorControl
                    error={fieldErrors.mutedColor}
                    label="Muted text color"
                    onChange={(mutedColor) => updateTypography({ mutedColor })}
                    value={draftConfig.typography.mutedColor}
                  />
                  <ColorControl
                    error={fieldErrors.accentColor}
                    label="Accent color"
                    onChange={(accentColor) => updateTypography({ accentColor })}
                    value={draftConfig.typography.accentColor}
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === "appearance" && (
            <div className="identity-studio__panel-group" key={activeTab}>
              <div className="identity-studio__subcard archive-surface">
                <h3>Background, surfaces &amp; framing</h3>
                <div className="identity-studio__field-grid">
                  <label className="achievement-admin-field">
                    <span>Background mode</span>
                    <select
                      onChange={(event) =>
                        updateAppearance({
                          backgroundMode:
                            event.target.value as ProfileBackgroundMode,
                        })
                      }
                      value={draftConfig.appearance.backgroundMode}
                    >
                      {profileBackgroundModes.map((mode) => (
                        <option key={mode} value={mode}>
                          {mode === "archive-void"
                            ? "Archive Void (default)"
                            : mode[0]!.toUpperCase() + mode.slice(1)}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="achievement-admin-field">
                    <span>Name placement</span>
                    <select
                      onChange={(event) =>
                        updateAppearance({
                          namePlacement:
                            event.target.value as ProfileNamePlacement,
                        })
                      }
                      value={draftConfig.appearance.namePlacement}
                    >
                      {profileNamePlacements.map((placement) => (
                        <option key={placement} value={placement}>
                          {placement === "above-intro"
                            ? "Above introduction"
                            : "Below introduction"}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="achievement-admin-field">
                    <span>Border style</span>
                    <select
                      onChange={(event) =>
                        updateAppearance({
                          borderStyle: event.target.value as ProfileBorderStyle,
                        })
                      }
                      value={draftConfig.appearance.borderStyle}
                    >
                      {profileBorderStyles.map((style) => (
                        <option key={style} value={style}>
                          {style[0]!.toUpperCase() + style.slice(1)}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="achievement-admin-field">
                    <span>Shadow preset</span>
                    <select
                      onChange={(event) =>
                        updateAppearance({
                          shadowPreset:
                            event.target.value as ProfileShadowPreset,
                        })
                      }
                      value={draftConfig.appearance.shadowPreset}
                    >
                      {profileShadowPresets.map((preset) => (
                        <option key={preset} value={preset}>
                          {preset[0]!.toUpperCase() + preset.slice(1)}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="achievement-admin-field">
                    <span>
                      Border radius ({draftConfig.appearance.borderRadiusPx}px)
                    </span>
                    <input
                      max={28}
                      min={0}
                      onChange={(event) =>
                        updateAppearance({
                          borderRadiusPx: Number(event.target.value),
                        })
                      }
                      type="range"
                      value={draftConfig.appearance.borderRadiusPx}
                    />
                  </label>

                  <label className="achievement-admin-field">
                    <span>
                      Section gap ({draftConfig.appearance.sectionGapPx}px)
                    </span>
                    <input
                      max={72}
                      min={16}
                      onChange={(event) =>
                        updateAppearance({
                          sectionGapPx: Number(event.target.value),
                        })
                      }
                      type="range"
                      value={draftConfig.appearance.sectionGapPx}
                    />
                  </label>

                  <label className="achievement-admin-field">
                    <span>
                      Content padding ({draftConfig.appearance.contentPaddingPx}px)
                    </span>
                    <input
                      max={64}
                      min={16}
                      onChange={(event) =>
                        updateAppearance({
                          contentPaddingPx: Number(event.target.value),
                        })
                      }
                      type="range"
                      value={draftConfig.appearance.contentPaddingPx}
                    />
                  </label>

                  <label className="achievement-admin-field">
                    <span>Hero alignment ({previewViewport})</span>
                    <select
                      onChange={(event) => {
                        const alignment = event.target.value as ProfileAlignment;
                        const currentSections =
                          draftConfig.layout[previewViewport].sections;
                        updateViewportSections(
                          previewViewport,
                          currentSections.map((section) =>
                            section.id === "hero"
                              ? { ...section, alignment }
                              : section,
                          ),
                        );
                      }}
                      value={heroSection?.alignment ?? "left"}
                    >
                      {profileAlignments.map((alignment) => (
                        <option key={alignment} value={alignment}>
                          {alignment[0]!.toUpperCase() + alignment.slice(1)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="identity-studio__field-grid">
                  {draftConfig.appearance.backgroundMode === "solid" && (
                    <ColorControl
                      error={fieldErrors.backgroundColor}
                      label="Background color"
                      onChange={(backgroundColor) =>
                        updateAppearance({ backgroundColor })
                      }
                      value={draftConfig.appearance.backgroundColor}
                    />
                  )}
                  {draftConfig.appearance.backgroundMode === "gradient" && (
                    <>
                      <ColorControl
                        error={fieldErrors.gradientFrom}
                        label="Gradient start"
                        onChange={(gradientFrom) =>
                          updateAppearance({ gradientFrom })
                        }
                        value={draftConfig.appearance.gradientFrom}
                      />
                      <ColorControl
                        error={fieldErrors.gradientTo}
                        label="Gradient end"
                        onChange={(gradientTo) =>
                          updateAppearance({ gradientTo })
                        }
                        value={draftConfig.appearance.gradientTo}
                      />
                      <label className="achievement-admin-field">
                        <span>
                          Gradient angle ({draftConfig.appearance.gradientAngle}
                          °)
                        </span>
                        <input
                          max={360}
                          min={0}
                          onChange={(event) =>
                            updateAppearance({
                              gradientAngle: Number(event.target.value),
                            })
                          }
                          type="range"
                          value={draftConfig.appearance.gradientAngle}
                        />
                      </label>
                    </>
                  )}
                  <ColorControl
                    error={fieldErrors.surfaceColor}
                    label="Card surface color"
                    onChange={(surfaceColor) =>
                      updateAppearance({ surfaceColor })
                    }
                    value={draftConfig.appearance.surfaceColor}
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === "layout" && (
            <LayoutEditor
              onChangeSections={(nextSections) =>
                updateViewportSections(previewViewport, nextSections)
              }
              onChangeViewport={setPreviewViewport}
              onSelectSection={setSelectedSectionId}
              sections={draftConfig.layout[previewViewport].sections}
              selectedSectionId={selectedSectionId}
              viewport={previewViewport}
            />
          )}
        </div>

        <aside
          aria-label="Live public profile preview"
          className="identity-studio__preview-pane"
        >
          <div className="identity-studio__preview-header archive-surface">
            <div>
              <h3>Live Preview</h3>
              <p className="achievement-admin-hint">
                Uses the exact /profile components. Previewing drafts does not
                modify the public page.
              </p>
            </div>
            <div
              className="identity-studio__segmented"
              role="group"
              aria-label="Preview device viewport"
            >
              <button
                aria-pressed={previewViewport === "desktop"}
                className={previewViewport === "desktop" ? "is-active" : undefined}
                onClick={() => setPreviewViewport("desktop")}
                type="button"
              >
                Desktop
              </button>
              <button
                aria-pressed={previewViewport === "mobile"}
                className={previewViewport === "mobile" ? "is-active" : undefined}
                onClick={() => setPreviewViewport("mobile")}
                type="button"
              >
                Mobile
              </button>
            </div>
          </div>

          <div
            className={`identity-studio__preview-frame identity-studio__preview-frame--${previewViewport}`}
          >
            <ProfileView
              avatarUrl={draftAvatar?.signedUrl ?? null}
              config={draftConfig}
              onSelectSection={(id) => {
                setSelectedSectionId(id);
                setActiveTab("layout");
              }}
              selectedSectionId={
                activeTab === "layout" ? selectedSectionId : null
              }
              socialLinks={data.publicSocialLinks}
              viewport={previewViewport}
            />
          </div>
        </aside>
      </div>
    </section>
  );
}

export function IdentityStudio({ data }: { data: IdentityStudioData }) {
  const router = useRouter();
  const [confirmingInit, setConfirmingInit] = useState(false);
  const [initMessage, setInitMessage] = useState("");

  if (data.status === "ready") {
    return <ReadyIdentityStudio data={data} />;
  }

  const confirmInitialization = async (code: string) => {
    try {
      const result = await initializeOwnerProfileAction(code);
      if (result.status === "success") {
        setInitMessage(result.message);
        router.refresh();
      }
      return {
        success: result.status === "success",
        message: result.message,
      };
    } catch {
      return {
        success: false,
        message: "Owner profile initialization could not be completed.",
      };
    }
  };

  return (
    <section
      aria-labelledby="identity-studio-unavailable-title"
      className="admin-panel identity-studio"
    >
      <header className="admin-panel__heading">
        <p className="page-eyebrow">MODULE / IDENTITY STUDIO</p>
        <h2 id="identity-studio-unavailable-title">Visual Identity Studio</h2>
      </header>

      {initMessage && (
        <p className="achievement-admin-feedback" role="status">
          {initMessage}
        </p>
      )}

      {data.status === "profile_missing" ? (
        <div className="socials-admin__unavailable">
          <p role="status">{unavailableStatusMessage(data.status)}</p>
          {!confirmingInit ? (
            <button
              className="admin-action-button"
              onClick={() => setConfirmingInit(true)}
              type="button"
            >
              Connect existing profile
            </button>
          ) : (
            <FreshMfaConfirmation
              description="This one-time action connects the canonical HerobrineSiva profile row with your authenticated owner account."
              onCancel={() => setConfirmingInit(false)}
              onConfirm={confirmInitialization}
              operation="Connect the existing profile to the owner account"
            />
          )}
        </div>
      ) : (
        <p className="socials-admin__unavailable" role="alert">
          {unavailableStatusMessage(data.status)}
        </p>
      )}
    </section>
  );
}
