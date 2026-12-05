"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  deleteHallOfFamePostAction,
  setHallOfFamePublicationAction,
} from "@/features/hall-of-fame/server/actions";
import { HallOfFamePostEditor } from "@/features/hall-of-fame/components/hall-of-fame-post-editor";
import type { HallOfFameAdminData } from "@/features/hall-of-fame/server/admin-repository";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(value));
}

export function HallOfFameStudio({ data }: { data: HallOfFameAdminData }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState("");

  if (data.status !== "ready") {
    const message =
      data.status === "forbidden"
        ? "Hall of Fame management is reserved for the owner account."
        : data.status === "migration_missing"
          ? "Apply the Hall of Fame database migration before managing posts."
          : data.status === "unavailable"
            ? "The authenticated Supabase database is unavailable."
            : "Hall of Fame posts could not be loaded.";
    return (
      <section aria-labelledby="hall-admin-unavailable-title" className="admin-panel">
        <p className="page-eyebrow">MODULE / HALL OF FAME</p>
        <h2 id="hall-admin-unavailable-title">Hall of Fame unavailable</h2>
        <p role="alert">{message}</p>
      </section>
    );
  }

  function runPostAction(callback: () => Promise<{ status: string; message: string }>) {
    setFeedback("");
    startTransition(async () => {
      const result = await callback();
      setFeedback(result.message);
      if (result.status === "success") router.refresh();
    });
  }

  function deletePost(postId: string) {
    if (
      !window.confirm(
        "Delete this Hall of Fame post permanently? Uploaded photographs remain in the private Media Library.",
      )
    ) {
      return;
    }
    runPostAction(() => deleteHallOfFamePostAction(postId, "DELETE"));
  }

  return (
    <div className="hall-admin">
      <section className="admin-panel hall-admin__intro">
        <div className="admin-panel__heading">
          <p className="page-eyebrow">ARCHIVE / MOMENTS & MILESTONES</p>
          <h2>Hall of Fame</h2>
          <p className="achievement-admin-hint">
            Keep the meaningful moments here. Drafts are private; publishing makes
            the story and its selected photographs visible in the public archive.
          </p>
        </div>
        {feedback && (
          <p className="achievement-admin-feedback" role="status">
            {feedback}
          </p>
        )}
      </section>

      <section className="admin-panel" aria-labelledby="hall-admin-create-title">
        <div className="admin-panel__heading">
          <p className="page-eyebrow">COMPOSE / NEW MEMORY</p>
          <h2 id="hall-admin-create-title">Create a post</h2>
        </div>
        <HallOfFamePostEditor key={`new-post-${data.posts.length}`} />
      </section>

      <section className="admin-panel" aria-labelledby="hall-admin-posts-title">
        <div className="admin-panel__heading">
          <p className="page-eyebrow">COLLECTION / {data.posts.length} POSTS</p>
          <h2 id="hall-admin-posts-title">Your stories</h2>
        </div>
        {data.posts.length === 0 ? (
          <div className="admin-empty-state">
            <p>No memories have been saved yet.</p>
            <span>Your first draft will be kept private until you publish it.</span>
          </div>
        ) : (
          <ol className="hall-admin-post-list">
            {data.posts.map((post) => (
              <li className="hall-admin-post" key={post.id}>
                <div className="hall-admin-post__heading">
                  <div>
                    <p className="page-eyebrow">
                      {post.publicationState === "published" ? "PUBLISHED" : "DRAFT"}
                    </p>
                    <h3>{post.title || "Untitled memory"}</h3>
                    <p>{formatDate(post.publishedAt ?? post.createdAt)}</p>
                  </div>
                  <div className="achievement-admin-row-actions">
                    <button
                      className="achievement-admin-text-button"
                      disabled={pending}
                      onClick={() =>
                        runPostAction(() =>
                          setHallOfFamePublicationAction(
                            post.id,
                            post.publicationState === "published" ? "draft" : "published",
                          ),
                        )
                      }
                      type="button"
                    >
                      {post.publicationState === "published" ? "Unpublish" : "Publish"}
                    </button>
                    <button
                      className="achievement-admin-danger"
                      disabled={pending}
                      onClick={() => deletePost(post.id)}
                      type="button"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                <details className="hall-admin-post__editor">
                  <summary>Edit story</summary>
                  <HallOfFamePostEditor key={`${post.id}-${post.updatedAt}`} post={post} />
                </details>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
