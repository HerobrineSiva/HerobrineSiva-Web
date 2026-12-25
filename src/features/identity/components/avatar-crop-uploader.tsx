"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  MorphingActionButton,
  type MorphingActionState,
} from "@/components/ui/morphing-action-button";
import {
  profileAvatarPlacements,
  profileAvatarShapes,
  profileAvatarSizes,
  type ProfileAppearanceSettings,
  type ProfileIdentityContent,
} from "@/features/identity/config";
import { optimizeAvatarFile } from "@/features/identity/components/avatar-optimization";
import { AVATAR_MAX_FILE_SIZE } from "@/features/identity/constants";
import type { AvatarMediaPreview } from "@/features/identity/server/admin-repository";

type AvatarCropUploaderProps = {
  identity: ProfileIdentityContent;
  appearance: ProfileAppearanceSettings;
  draftAvatar: AvatarMediaPreview | null;
  publishedAvatar: AvatarMediaPreview | null;
  busy: boolean;
  onUpdateIdentity: (patch: Partial<ProfileIdentityContent>) => void;
  onUpdateAppearance: (patch: Partial<ProfileAppearanceSettings>) => void;
  onUploadFile: (file: File, altText: string) => Promise<boolean>;
  onRemoveDraftAvatar: () => Promise<void>;
};

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function AvatarCropUploader({
  identity,
  appearance,
  draftAvatar,
  publishedAvatar,
  busy,
  onUpdateIdentity,
  onUpdateAppearance,
  onUploadFile,
  onRemoveDraftAvatar,
}: AvatarCropUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [localError, setLocalError] = useState("");
  const [uploadPhase, setUploadPhase] = useState<
    "idle" | "optimizing" | "uploading" | "completed"
  >("idle");
  const isUploadingOrOptimizing =
    uploadPhase === "optimizing" || uploadPhase === "uploading";

  useEffect(() => {
    if (uploadPhase !== "completed") return;
    const timeout = window.setTimeout(() => {
      setUploadPhase("idle");
    }, 2000);
    return () => window.clearTimeout(timeout);
  }, [uploadPhase]);

  const handleSelectFile = (event: ChangeEvent<HTMLInputElement>) => {
    setLocalError("");
    setUploadPhase("idle");
    const file = event.target.files?.[0] ?? null;
    if (!file) return;

    if (!ALLOWED_TYPES.has(file.type)) {
      setLocalError("Only JPEG, PNG, and WebP images are supported.");
      return;
    }
    if (file.size === 0 || file.size > AVATAR_MAX_FILE_SIZE) {
      setLocalError("Profile pictures must be between 1 byte and 5 MiB.");
      return;
    }

    if (localPreviewUrl) {
      URL.revokeObjectURL(localPreviewUrl);
    }
    setSelectedFile(file);
    setLocalPreviewUrl(URL.createObjectURL(file));
  };

  const handleUpload = async () => {
    if (!selectedFile || isUploadingOrOptimizing) return;
    setLocalError("");
    setUploadPhase("optimizing");
    try {
      const optimized = await optimizeAvatarFile(
        selectedFile,
        identity.avatarCrop.focalX,
        identity.avatarCrop.focalY,
        identity.avatarCrop.zoom,
      );
      setUploadPhase("uploading");
      const uploaded = await onUploadFile(optimized, identity.avatarAltText);
      if (!uploaded) {
        setUploadPhase("idle");
        return;
      }
      if (localPreviewUrl) {
        URL.revokeObjectURL(localPreviewUrl);
      }
      setSelectedFile(null);
      setLocalPreviewUrl(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      setUploadPhase("completed");
    } catch {
      setLocalError(
        "The image upload could not be completed. Your selected image is still available; retry the upload.",
      );
      setUploadPhase("idle");
    }
  };

  const uploadButtonState: MorphingActionState = isUploadingOrOptimizing
    ? "processing"
    : uploadPhase === "completed"
      ? "completed"
      : "idle";

  const activePreviewUrl = localPreviewUrl ?? draftAvatar?.signedUrl ?? null;

  return (
    <div className="identity-studio__panel-group">
      <div className="identity-studio__subcard archive-surface">
        <div className="identity-studio__avatar-header">
          <div>
            <h3>Profile picture</h3>
            <p className="achievement-admin-hint">
              Uploaded images stay private in storage until you explicitly publish.
            </p>
          </div>
          <span className="admin-status-badge admin-status-badge--small">
            {draftAvatar
              ? publishedAvatar?.mediaId === draftAvatar.mediaId
                ? "Published"
                : "Private draft"
              : "Using HS sigil"}
          </span>
        </div>

        <div className="identity-studio__avatar-stage">
          <div
            className={`identity-studio__avatar-preview identity-studio__avatar-preview--${appearance.avatarShape}`}
          >
            {activePreviewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                alt={identity.avatarAltText || "Profile portrait preview"}
                src={activePreviewUrl}
                style={{
                  objectPosition: `${identity.avatarCrop.focalX}% ${identity.avatarCrop.focalY}%`,
                  transform: `scale(${identity.avatarCrop.zoom})`,
                }}
              />
            ) : (
              <span className="identity-studio__avatar-empty">No image</span>
            )}
          </div>

          <div className="identity-studio__avatar-controls">
            <label className="achievement-admin-field">
              <span>Select image (JPEG, PNG, WebP · max 5 MiB)</span>
              <input
                accept="image/jpeg,image/png,image/webp"
                disabled={busy || isUploadingOrOptimizing}
                onChange={handleSelectFile}
                ref={fileInputRef}
                type="file"
              />
            </label>

            <label className="achievement-admin-field">
              <span>Image alternative text</span>
              <input
                maxLength={200}
                onChange={(event) =>
                  onUpdateIdentity({ avatarAltText: event.target.value })
                }
                placeholder="Describe your profile picture for accessibility"
                type="text"
                value={identity.avatarAltText}
              />
            </label>

            {localError && (
              <p className="achievement-admin-error" role="alert">
                {localError}
              </p>
            )}

            <div className="identity-studio__inline-actions">
              {(selectedFile || uploadPhase === "completed") && (
                <MorphingActionButton
                  completedLabel="Uploaded ✓"
                  disabled={busy}
                  idleLabel="Upload private draft"
                  onClick={handleUpload}
                  processingLabel={
                    uploadPhase === "optimizing"
                      ? "Optimizing profile picture"
                      : "Uploading private draft"
                  }
                  state={uploadButtonState}
                />
              )}
              {localPreviewUrl && (
                <button
                  className="achievement-admin-text-button"
                  disabled={busy || isUploadingOrOptimizing}
                  onClick={() => {
                    URL.revokeObjectURL(localPreviewUrl);
                    setLocalPreviewUrl(null);
                    setSelectedFile(null);
                    setUploadPhase("idle");
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  type="button"
                >
                  Cancel selection
                </button>
              )}
              {draftAvatar && !selectedFile && (
                <button
                  className="socials-admin__delete"
                  disabled={busy || isUploadingOrOptimizing}
                  onClick={() => {
                    setUploadPhase("idle");
                    void onRemoveDraftAvatar();
                  }}
                  type="button"
                >
                  Remove draft image
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="identity-studio__subcard archive-surface">
        <h3>Crop, framing &amp; placement</h3>
        <div className="identity-studio__field-grid">
          <label className="achievement-admin-field">
            <span>Horizontal focal point ({identity.avatarCrop.focalX}%)</span>
            <input
              max={100}
              min={0}
              onChange={(event) =>
                onUpdateIdentity({
                  avatarCrop: {
                    ...identity.avatarCrop,
                    focalX: Number(event.target.value),
                  },
                })
              }
              type="range"
              value={identity.avatarCrop.focalX}
            />
          </label>

          <label className="achievement-admin-field">
            <span>Vertical focal point ({identity.avatarCrop.focalY}%)</span>
            <input
              max={100}
              min={0}
              onChange={(event) =>
                onUpdateIdentity({
                  avatarCrop: {
                    ...identity.avatarCrop,
                    focalY: Number(event.target.value),
                  },
                })
              }
              type="range"
              value={identity.avatarCrop.focalY}
            />
          </label>

          <label className="achievement-admin-field">
            <span>Crop zoom ({identity.avatarCrop.zoom.toFixed(2)}×)</span>
            <input
              max={2.2}
              min={1}
              step={0.05}
              onChange={(event) =>
                onUpdateIdentity({
                  avatarCrop: {
                    ...identity.avatarCrop,
                    zoom: Number(event.target.value),
                  },
                })
              }
              type="range"
              value={identity.avatarCrop.zoom}
            />
          </label>

          <label className="achievement-admin-field">
            <span>Frame shape</span>
            <select
              onChange={(event) =>
                onUpdateAppearance({
                  avatarShape: event.target.value as ProfileAppearanceSettings["avatarShape"],
                })
              }
              value={appearance.avatarShape}
            >
              {profileAvatarShapes.map((shape) => (
                <option key={shape} value={shape}>
                  {shape[0]!.toUpperCase() + shape.slice(1)}
                </option>
              ))}
            </select>
          </label>

          <label className="achievement-admin-field">
            <span>Frame size</span>
            <select
              onChange={(event) =>
                onUpdateAppearance({
                  avatarSize: event.target.value as ProfileAppearanceSettings["avatarSize"],
                })
              }
              value={appearance.avatarSize}
            >
              {profileAvatarSizes.map((size) => (
                <option key={size} value={size}>
                  {size.toUpperCase()}
                </option>
              ))}
            </select>
          </label>

          <label className="achievement-admin-field">
            <span>Portrait placement</span>
            <select
              onChange={(event) =>
                onUpdateAppearance({
                  avatarPlacement:
                    event.target.value as ProfileAppearanceSettings["avatarPlacement"],
                })
              }
              value={appearance.avatarPlacement}
            >
              {profileAvatarPlacements.map((placement) => (
                <option key={placement} value={placement}>
                  {placement[0]!.toUpperCase() + placement.slice(1)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
    </div>
  );
}
