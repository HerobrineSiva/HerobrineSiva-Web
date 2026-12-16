"use client";

import { useState, useTransition } from "react";
import { HallOfFamePostCard } from "@/features/hall-of-fame/components/hall-of-fame-post-card";
import { loadOlderHallOfFameAction } from "@/features/hall-of-fame/server/actions";
import type {
  HallOfFameCursor,
  HallOfFamePost,
} from "@/features/hall-of-fame/types";
import type { PublicHallOfFameResult } from "@/features/hall-of-fame/server/public-repository";

export function HallOfFameFeed({
  initialResult,
}: {
  initialResult: PublicHallOfFameResult;
}) {
  const [posts, setPosts] = useState<readonly HallOfFamePost[]>(
    initialResult.status === "ready" ? initialResult.posts : [],
  );
  const [nextCursor, setNextCursor] = useState<HallOfFameCursor | null>(
    initialResult.status === "ready" ? initialResult.nextCursor : null,
  );
  const [hasMore, setHasMore] = useState(
    initialResult.status === "ready" && initialResult.hasMore,
  );
  const [loadError, setLoadError] = useState("");
  const [expandedPostId, setExpandedPostId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (initialResult.status !== "ready") {
    const message =
      initialResult.status === "migration_missing"
        ? "The Hall of Fame database migration is not installed yet."
        : initialResult.status === "unavailable"
          ? "The Hall of Fame archive is not configured in this environment."
          : "The Hall of Fame feed could not be loaded. Please try again later.";
    return (
      <section className="hall-of-fame-state" role="alert">
        <p className="page-eyebrow">ARCHIVE / HALL OF FAME</p>
        <h2>Memories are resting</h2>
        <p>{message}</p>
      </section>
    );
  }

  function loadOlder() {
    if (!nextCursor) return;
    setLoadError("");
    startTransition(async () => {
      const result = await loadOlderHallOfFameAction(nextCursor);
      if (result.status === "success") {
        setPosts((current) => [...current, ...result.posts]);
        setNextCursor(result.nextCursor);
        setHasMore(result.hasMore);
      } else {
        setLoadError(result.message);
      }
    });
  }

  return (
    <div className="hall-of-fame-feed">
      {posts.length > 0 ? (
        <div className="hall-of-fame-feed__posts">
          {posts.map((post) => (
            <HallOfFamePostCard
              key={post.id}
              post={post}
              expanded={expandedPostId === post.id}
              onToggle={() =>
                setExpandedPostId((current) =>
                  current === post.id ? null : post.id,
                )
              }
            />
          ))}
        </div>
      ) : (
        <section className="hall-of-fame-state">
          <span aria-hidden="true" className="hall-of-fame-state__mark">✦</span>
          <h2>The next chapter is still being written.</h2>
          <p>
            This collection is waiting for its first published memory. Come back
            soon.
          </p>
        </section>
      )}

      {hasMore && (
        <div className="hall-of-fame-feed__older">
          {loadError && <p role="alert">{loadError}</p>}
          <button
            className="hall-of-fame-text-button"
            disabled={pending}
            onClick={loadOlder}
            type="button"
          >
            {pending ? "Opening older memories…" : "Load older memories"}
          </button>
        </div>
      )}
    </div>
  );
}
