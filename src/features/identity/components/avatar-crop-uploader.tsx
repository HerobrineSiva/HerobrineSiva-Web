"use client";

import { useRef, useState, type ChangeEvent } from "react";
import {
  profileAvatarPlacements,
  profileAvatarShapes,
  profileAvatarSizes,
  type ProfileAppearanceSettings,
  type ProfileIdentityContent,
} from "@/features/identity/config";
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

async function optimizeAvatarFile(
  file: File,
  focalX: number,
  focalY: number,
  zoom: number,
): Promise<File> {
  if (typeof document === "undefined" || typeof createImageBitmap !== "function") {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    const targetSize = Math.min(1024, Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return file;
    }

    const baseScale = Math.max(targetSize / bitmap.width, targetSize / bitmap.height);
    const drawScale = baseScale * Math.max(1, zoom);
    const drawWidth = bitmap.width * drawScale;
    const drawHeight = bitmap.height * drawScale;
    const overflowX = Math.max(0, drawWidth - targetSize);
    const overflowY = Math.max(0, drawHeight - targetSize);
    const offsetX = -overflowX * (focalX / 100);
    const offsetY = -overflowY * (focalY / 100);

    ctx.drawImage(bitmap, offsetX, offsetY, drawWidth, drawHeight);
    bitmap.close();

    const preferredType =
      file.type === "image/png" ? "image/png" : "image/webp";
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, preferredType, 0.9),
    );
    if (!blob || blob.size === 0 || blob.size > AVATAR_MAX_FILE_SIZE) {
      return file;
    }

    const ext = preferredType === "image/png" ? ".png" : ".webp";
    const baseName = file.name.replace(/\.[^.]+$/, "") || "avatar";
    return new File([blob], `${baseName}${ext}`, { type: preferredType });
  } catch {
    return file;
  }
}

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
  const [optimizing, setOptimizing] = useState(false);

  const handleSelectFile = (event: ChangeEvent<HTMLInputElement>) => {
    setLocalError("");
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
    if (!selectedFile) return;
    setLocalError("");
    setOptimizing(true);
    try {
      const optimized = await optimizeAvatarFile(
        selectedFile,
        identity.avatarCrop.focalX,
        identity.avatarCrop.focalY,
        identity.avatarCrop.zoom,
      );
      const uploaded = await onUploadFile(optimized, identity.avatarAltText);
      if (!uploaded) return;
      if (localPreviewUrl) {
        URL.revokeObjectURL(localPreviewUrl);
      }
      setSelectedFile(null);
      setLocalPreviewUrl(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } finally {
      setOptimizing(false);
    }
  };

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
                disabled={busy || optimizing}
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
              {selectedFile && (
                <button
                  className="admin-action-button"
                  disabled={busy || optimizing}
                  onClick={handleUpload}
                  type="button"
                >
                  {optimizing ? "Optimizing…" : "Upload private draft"}
                </button>
              )}
              {localPreviewUrl && (
                <button
                  className="achievement-admin-text-button"
                  disabled={busy || optimizing}
                  onClick={() => {
                    URL.revokeObjectURL(localPreviewUrl);
                    setLocalPreviewUrl(null);
                    setSelectedFile(null);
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
                  disabled={busy || optimizing}
                  onClick={onRemoveDraftAvatar}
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
