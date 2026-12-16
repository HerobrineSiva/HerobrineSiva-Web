import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HallOfFameFeed } from "@/features/hall-of-fame/components/hall-of-fame-feed";
import type { HallOfFamePost } from "@/features/hall-of-fame/types";

const actions = vi.hoisted(() => ({
  loadOlderHallOfFameAction: vi.fn(),
}));

vi.mock("next/image", () => ({
  default: () => null,
}));
vi.mock("@/features/hall-of-fame/server/actions", () => actions);

const post: HallOfFamePost = {
  id: "a1111111-1111-4111-8111-111111111111",
  title: "The first milestone",
  body: "A story worth keeping.",
  publishedAt: "2026-12-05T10:00:00Z",
  images: [],
};

beforeEach(() => {
  actions.loadOlderHallOfFameAction.mockReset();
});

describe("Hall of Fame public feed", () => {
  it("renders a clear empty state", () => {
    render(
      <HallOfFameFeed
        initialResult={{
          status: "ready",
          posts: [],
          hasMore: false,
          nextCursor: null,
        }}
      />,
    );
    expect(
      screen.getByRole("heading", { name: /next chapter is still being written/i }),
    ).toBeInTheDocument();
  });

  it("starts each showcase entry collapsed and hides its story from assistive technology", () => {
    render(
      <HallOfFameFeed
        initialResult={{
          status: "ready",
          posts: [post],
          hasMore: false,
          nextCursor: null,
        }}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "The first milestone" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Read more ↓" })).toHaveAttribute("aria-expanded", "false");
    expect(document.getElementById(`hall-post-story-${post.id}`)).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByRole("button", { name: /like/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /reflections/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Leave a thought")).not.toBeInTheDocument();
  });


  it("allows only one post to be expanded at a time", () => {
    const secondPost: HallOfFamePost = {
      ...post,
      id: "b2222222-2222-4222-8222-222222222222",
      title: "Another milestone",
      body: "Another story worth keeping.",
    };

    render(
      <HallOfFameFeed
        initialResult={{
          status: "ready",
          posts: [post, secondPost],
          hasMore: false,
          nextCursor: null,
        }}
      />,
    );

    const firstStory = document.getElementById(`hall-post-story-${post.id}`);
    const secondStory = document.getElementById(`hall-post-story-${secondPost.id}`);
    const readButtons = screen.getAllByRole("button", { name: "Read more ↓" });

    fireEvent.click(readButtons[0]);
    expect(firstStory).toHaveAttribute("aria-hidden", "false");
    expect(screen.getAllByRole("button", { name: "Show less ↑" })).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Read more ↓" }));
    expect(firstStory).toHaveAttribute("aria-hidden", "true");
    expect(secondStory).toHaveAttribute("aria-hidden", "false");
    expect(screen.getAllByRole("button", { name: "Show less ↑" })).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Show less ↑" }));
    expect(secondStory).toHaveAttribute("aria-hidden", "true");
    expect(screen.getAllByRole("button", { name: "Read more ↓" })).toHaveLength(2);
  });

  it("loads the next cursor page without disturbing the current feed", async () => {
    const olderPost = { ...post, id: "b2222222-2222-4222-8222-222222222222", title: "An older memory" };
    actions.loadOlderHallOfFameAction.mockResolvedValue({
      status: "success",
      posts: [olderPost],
      hasMore: false,
      nextCursor: null,
    });

    render(
      <HallOfFameFeed
        initialResult={{
          status: "ready",
          posts: [post],
          hasMore: true,
          nextCursor: { id: post.id, publishedAt: post.publishedAt },
        }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Load older memories" }));

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "An older memory" })).toBeInTheDocument(),
    );
    expect(screen.getByRole("heading", { name: "The first milestone" })).toBeInTheDocument();
    expect(actions.loadOlderHallOfFameAction).toHaveBeenCalledWith({
      id: post.id,
      publishedAt: post.publishedAt,
    });
  });
});
