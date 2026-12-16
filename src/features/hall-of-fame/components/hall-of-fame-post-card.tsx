"use client";

import Image, { type ImageLoaderProps } from "next/image";
import type { HallOfFamePost } from "@/features/hall-of-fame/types";

function originalImageLoader({ src }: ImageLoaderProps) {
  return src;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(value));
}

"use client";

import Image, { type ImageLoaderProps } from "next/image";
import type { HallOfFamePost } from "@/features/hall-of-fame/types";

function originalImageLoader({ src }: ImageLoaderProps) {
  return src;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(value));
}

export function HallOfFamePostCard({
  post,
  expanded,
  onToggle,
}: {
  post: HallOfFamePost;
  expanded: boolean;
  onToggle: () => void;
}) {
  const storyId = `hall-post-story-${post.id}`;

  return (
    <article
      aria-labelledby={`hall-post-title-${post.id}`}
      className={`hall-of-fame-card${expanded ? " is-expanded" : ""}`}
    >
      <header className="hall-of-fame-card__header">
        <p className="page-eyebrow">A MOMENT REMEMBERED</p>
        <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
        <h2 id={`hall-post-title-${post.id}`}>
          {post.title || `Hall of Fame moment from ${formatDate(post.publishedAt)}`}
        </h2>
      </header>

      {post.images.length > 0 && (
        <div
          aria-label="Photographs"
          className={`hall-of-fame-gallery hall-of-fame-gallery--${Math.min(post.images.length, 3)}`}
        >
          {post.images.map((image, index) => (
            <figure className="hall-of-fame-gallery__image" key={image.url}>
              <Image
                alt={image.altText || (post.title ? `${post.title}, photograph ${index + 1}` : `Hall of Fame moment, photograph ${index + 1}`)}
                fill
                loader={originalImageLoader}
                sizes="(max-width: 720px) 100vw, 48rem"
                src={image.url}
                unoptimized
              />
            </figure>
          ))}
        </div>
      )}

      <div
        aria-hidden={!expanded}
        className="hall-of-fame-card__expandable"
        id={storyId}
        inert={!expanded}
      >
        <div className="hall-of-fame-card__expandable-inner">
          <div className="hall-of-fame-card__story">
            {post.body.split(/\n{2,}/).map((paragraph, index) => (
              <p key={`${post.id}-${index}`}>{paragraph}</p>
            ))}
          </div>
        </div>
      </div>

      <div className="hall-of-fame-card__footer">
        <button
          aria-controls={storyId}
          aria-expanded={expanded}
          className="hall-of-fame-text-button"
          onClick={onToggle}
          type="button"
        >
          {expanded ? "Show less ↑" : "Read more ↓"}
        </button>
      </div>
    </article>
  );
}
