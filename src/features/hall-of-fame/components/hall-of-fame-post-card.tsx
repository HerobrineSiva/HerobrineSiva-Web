"use client";

import Image, { type ImageLoaderProps } from "next/image";
import { ShimmerReveal } from "@/components/ui/shimmer-reveal";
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

export function HallOfFamePostCard({ post }: { post: HallOfFamePost }) {
  return (
    <ShimmerReveal revealKey={post.id}>
      <article
        aria-labelledby={`hall-post-title-${post.id}`}
        className="hall-of-fame-card"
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

      <div className="hall-of-fame-card__story">
        {post.body.split(/\n{2,}/).map((paragraph, index) => (
          <p key={`${post.id}-${index}`}>{paragraph}</p>
        ))}
      </div>
      </article>
    </ShimmerReveal>
  );
}
