"use client";

import Image, { type ImageLoaderProps } from "next/image";
import { useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  saveHallOfFamePostAction,
  type HallOfFameActionResult,
} from "@/features/hall-of-fame/server/actions";
import type { HallOfFameAdminPost } from "@/features/hall-of-fame/server/admin-repository";
import { MorphingActionButton } from "@/components/ui/morphing-action-button";

const initialState: HallOfFameActionResult | null = null;

function originalImageLoader({ src }: ImageLoaderProps) {
  return src;
}

export function HallOfFamePostEditor({
  post,
}: {
  post?: HallOfFameAdminPost;
}) {
  const [state, action, pending] = useActionState(
    saveHallOfFamePostAction,
    initialState,
  );
  const [title, setTitle] = useState(post?.title ?? "");
  const [body, setBody] = useState(post?.body ?? "");
  const [retainedMediaIds, setRetainedMediaIds] = useState(
    () => new Set(post?.images.map((image) => image.mediaId) ?? []),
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
  const fieldErrors =
    state && state.status !== "success" ? state.fieldErrors : undefined;

  useEffect(
    () => () => previews.forEach(({ url }) => URL.revokeObjectURL(url)),
    [previews],
  );

  useEffect(() => {
    if (state?.status === "success") router.refresh();
  }, [router, state]);

  const availableSlots = Math.max(0, 5 - retainedMediaIds.size);

  return (
    <form action={action} className="achievement-admin-form hall-admin-editor">
      <input name="id" type="hidden" value={post?.id ?? ""} />
      <div className="achievement-admin-form__grid">
        <label className="achievement-admin-field achievement-admin-field--wide">
          <span>Title <small>Optional</small></span>
          <input
            aria-invalid={Boolean(fieldErrors?.title)}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={160}
            name="title"
            placeholder="A moment worth remembering"
            value={title}
          />
          {fieldErrors?.title && (
            <span className="achievement-admin-error" role="alert">
              {fieldErrors.title}
            </span>
          )}
        </label>
        <label className="achievement-admin-field achievement-admin-field--wide">
          <span>Story</span>
          <textarea
            aria-invalid={Boolean(fieldErrors?.body)}
            onChange={(event) => setBody(event.target.value)}
            maxLength={10000}
            name="body"
            placeholder="Tell the story behind this memory…"
            required
            rows={8}
            value={body}
          />
          {fieldErrors?.body && (
            <span className="achievement-admin-error" role="alert">
              {fieldErrors.body}
            </span>
          )}
        </label>
      </div>

      {post && post.images.length > 0 && (
        <fieldset className="hall-admin-images">
          <legend>Photographs already attached</legend>
          <div className="hall-admin-images__grid">
            {post.images.map((image) => (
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
        <span>Add photographs</span>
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
          Up to {availableSlots} additional JPEG, PNG, or WebP images; 10 MiB each
          and 20 MiB total. Files are signature-checked on the server.
        </span>
        {fieldErrors?.photos && (
          <span className="achievement-admin-error" role="alert">
            {fieldErrors.photos}
          </span>
        )}
      </label>

      {(retainedMediaIds.size || previews.length) ? (
        <div className="hall-admin-preview">
          <p className="page-eyebrow">PREVIEW / PHOTOGRAPHS</p>
          <div className="hall-admin-preview__images">
            {post?.images.filter((image) => retainedMediaIds.has(image.mediaId)).map((image) => (
              <Image
                alt={image.altText || image.filename}
                height={180}
                key={image.mediaId}
                loader={originalImageLoader}
                src={image.url}
                unoptimized
                width={240}
              />
            ))}
            {previews.map(({ file, url }) => (
              <Image
                alt={file.name}
                height={180}
                key={`${file.name}-${file.lastModified}`}
                loader={originalImageLoader}
                src={url}
                unoptimized
                width={240}
              />
            ))}
          </div>
        </div>
      ) : null}

      <section className="hall-admin-preview" aria-label="Story preview">
        <p className="page-eyebrow">PREVIEW / STORY</p>
        <h3>{title || "A moment remembered"}</h3>
        <p className="hall-admin-preview__story">{body || "Your story will appear here after you begin writing."}</p>
      </section>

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
          processingLabel="Saving story"
          state={pending ? "processing" : state?.status === "success" ? "completed" : "idle"}
          type="submit"
          value="draft"
          variant="ghost"
        />
        <MorphingActionButton
          completedLabel="Story saved ✓"
          idleLabel={post?.publicationState === "published" ? "Save & publish" : "Publish post"}
          name="publicationState"
          processingLabel="Publishing story"
          state={pending ? "processing" : state?.status === "success" ? "completed" : "idle"}
          type="submit"
          value="published"
        />
      </div>
      <p aria-live="polite" className="admin-visually-hidden" role="status">
        {pending ? "Saving Hall of Fame post" : ""}
      </p>
    </form>
  );
}
