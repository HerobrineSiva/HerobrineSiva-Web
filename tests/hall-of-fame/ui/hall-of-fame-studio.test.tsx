import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HallOfFameStudio } from "@/features/hall-of-fame/components/hall-of-fame-studio";
import type { HallOfFameAdminPost } from "@/features/hall-of-fame/server/admin-repository";

const mocks = vi.hoisted(() => ({
  refresh: vi.fn(),
  saveHallOfFamePostAction: vi.fn(),
  setHallOfFamePublicationAction: vi.fn(),
  deleteHallOfFamePostAction: vi.fn(),
}));

vi.mock("next/image", () => ({
  default: () => null,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mocks.refresh }),
}));
vi.mock("@/features/hall-of-fame/server/actions", () => ({
  saveHallOfFamePostAction: mocks.saveHallOfFamePostAction,
  setHallOfFamePublicationAction: mocks.setHallOfFamePublicationAction,
  deleteHallOfFamePostAction: mocks.deleteHallOfFamePostAction,
}));

const samplePost: HallOfFameAdminPost = {
  id: "a1111111-1111-4111-8111-111111111111",
  title: "First summit",
  body: "Reached the top before sunrise.",
  publicationState: "draft",
  publishedAt: null,
  createdAt: "2026-12-05T08:00:00Z",
  updatedAt: "2026-12-05T08:00:00Z",
  images: [],
};

beforeEach(() => {
  mocks.refresh.mockReset();
  mocks.saveHallOfFamePostAction.mockReset();
  mocks.setHallOfFamePublicationAction.mockReset().mockResolvedValue({
    status: "success",
    message: "Post published.",
  });
  mocks.deleteHallOfFamePostAction.mockReset().mockResolvedValue({
    status: "success",
    message: "Post deleted.",
  });
});

describe("HallOfFameStudio UI", () => {
  it("renders unavailable, migration_missing, and forbidden states safely", () => {
    const { rerender } = render(<HallOfFameStudio data={{ status: "forbidden" }} />);
    expect(
      screen.getByText(/reserved for the owner account/i),
    ).toBeInTheDocument();

    rerender(<HallOfFameStudio data={{ status: "migration_missing" }} />);
    expect(
      screen.getByText(/Apply the Hall of Fame database migration/i),
    ).toBeInTheDocument();

    rerender(<HallOfFameStudio data={{ status: "unavailable" }} />);
    expect(
      screen.getByText(/authenticated Supabase database is unavailable/i),
    ).toBeInTheDocument();
  });

  it("renders empty state and live story preview in the composer", () => {
    render(
      <HallOfFameStudio
        data={{ status: "ready", posts: [] }}
      />,
    );

    expect(
      screen.getByText(/No memories have been saved yet/i),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("A moment worth remembering"), {
      target: { value: "Dawn at the ridge" },
    });
    fireEvent.change(
      screen.getByPlaceholderText("Tell the story behind this memory…"),
      { target: { value: "We kept walking until the clouds cleared." } },
    );

    const preview = screen.getByLabelText("Story preview");
    expect(
      within(preview).getByRole("heading", { name: "Dawn at the ridge" }),
    ).toBeInTheDocument();
    expect(
      within(preview).getByText("We kept walking until the clouds cleared."),
    ).toBeInTheDocument();
  });

  it("handles publish and confirmed delete without comment moderation", async () => {
    const confirmSpy = vi
      .spyOn(window, "confirm")
      .mockReturnValueOnce(false)
      .mockReturnValue(true);

    render(
      <HallOfFameStudio
        data={{
          status: "ready",
          posts: [samplePost],
        }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() =>
      expect(mocks.setHallOfFamePublicationAction).toHaveBeenCalledWith(
        samplePost.id,
        "published",
      ),
    );
    expect(mocks.refresh).toHaveBeenCalled();

    const deleteButton = screen.getByRole("button", { name: "Delete" });
    await waitFor(() => expect(deleteButton).not.toBeDisabled());

    // First delete click is cancelled by window.confirm returning false
    fireEvent.click(deleteButton);
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(mocks.deleteHallOfFamePostAction).not.toHaveBeenCalled();

    // Second delete click is confirmed
    fireEvent.click(deleteButton);
    expect(confirmSpy).toHaveBeenCalledTimes(2);
    await waitFor(() =>
      expect(mocks.deleteHallOfFamePostAction).toHaveBeenCalledWith(
        samplePost.id,
        "DELETE",
      ),
    );
    expect(screen.queryByText(/Comments/i)).not.toBeInTheDocument();

    confirmSpy.mockRestore();
  });
});
