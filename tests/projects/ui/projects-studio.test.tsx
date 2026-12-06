import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProjectsStudio } from "@/features/projects/components/projects-studio";
import type { ProjectAdminRecord } from "@/features/projects/server/admin-repository";

const mocks = vi.hoisted(() => ({
  refresh: vi.fn(),
  saveProjectAction: vi.fn(),
  setProjectPublicationAction: vi.fn(),
  deleteProjectAction: vi.fn(),
}));

vi.mock("next/image", () => ({
  default: () => null,
}));
vi.mock("next/link", () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mocks.refresh }),
}));
vi.mock("@/features/projects/server/actions", () => ({
  saveProjectAction: mocks.saveProjectAction,
  setProjectPublicationAction: mocks.setProjectPublicationAction,
  deleteProjectAction: mocks.deleteProjectAction,
}));

const sampleProject: ProjectAdminRecord = {
  id: "a1111111-1111-4111-8111-111111111111",
  slug: "legacy-archive",
  title: "Legacy Archive",
  summary: "Digital archive",
  overview: "Full overview",
  status: "in_progress",
  year: 2026,
  sourceUrl: "https://github.com/herobrinesiva/archive",
  demoUrl: null,
  visibility: "private",
  publicationState: "draft",
  featured: false,
  sortOrder: 0,
  publishedAt: null,
  createdAt: "2026-12-06T00:00:00Z",
  updatedAt: "2026-12-06T00:00:00Z",
  categories: ["web"],
  technologies: ["Next.js", "Supabase"],
  challenge: null,
  approach: null,
  outcome: null,
  lessonsLearned: null,
  images: [],
};

beforeEach(() => {
  mocks.refresh.mockReset();
  mocks.saveProjectAction.mockReset();
  mocks.setProjectPublicationAction.mockReset().mockResolvedValue({
    status: "success",
    message: "Project published.",
  });
  mocks.deleteProjectAction.mockReset().mockResolvedValue({
    status: "success",
    message: "Project deleted.",
  });
});

describe("ProjectsStudio UI", () => {
  it("renders forbidden, migration_missing, and unavailable states safely", () => {
    const { rerender } = render(<ProjectsStudio data={{ status: "forbidden" }} />);
    expect(
      screen.getByText(/reserved for authorized administrators/i),
    ).toBeInTheDocument();

    rerender(<ProjectsStudio data={{ status: "migration_missing" }} />);
    expect(
      screen.getByText(/Apply the Projects database migration/i),
    ).toBeInTheDocument();

    rerender(<ProjectsStudio data={{ status: "unavailable" }} />);
    expect(
      screen.getByText(/authenticated Supabase database is unavailable/i),
    ).toBeInTheDocument();
  });

  it("renders empty state and opens the composer", () => {
    render(<ProjectsStudio data={{ status: "ready", records: [] }} />);
    expect(
      screen.getByText(/No projects have been recorded yet/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Add project" }));
    expect(
      screen.getByRole("heading", { name: "Create project" }),
    ).toBeInTheDocument();
  });

  it("supports publish, archive, search filtering, and confirmed deletion", async () => {
    const confirmSpy = vi
      .spyOn(window, "confirm")
      .mockReturnValueOnce(false)
      .mockReturnValue(true);

    render(
      <ProjectsStudio
        data={{ status: "ready", records: [sampleProject] }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() =>
      expect(mocks.setProjectPublicationAction).toHaveBeenCalledWith(
        sampleProject.id,
        "published",
      ),
    );
    expect(mocks.refresh).toHaveBeenCalled();

    const archiveButton = screen.getByRole("button", { name: "Archive" });
    await waitFor(() => expect(archiveButton).not.toBeDisabled());
    fireEvent.click(archiveButton);
    await waitFor(() =>
      expect(mocks.setProjectPublicationAction).toHaveBeenCalledWith(
        sampleProject.id,
        "archived",
      ),
    );

    const deleteButton = screen.getByRole("button", { name: "Delete" });
    await waitFor(() => expect(deleteButton).not.toBeDisabled());
    fireEvent.click(deleteButton);
    expect(mocks.deleteProjectAction).not.toHaveBeenCalled();

    fireEvent.click(deleteButton);
    await waitFor(() =>
      expect(mocks.deleteProjectAction).toHaveBeenCalledWith(
        sampleProject.id,
        "DELETE",
      ),
    );

    fireEvent.change(screen.getByLabelText("Filter projects"), {
      target: { value: "published" },
    });
    expect(
      screen.getByText(/No projects match the current search or filter/i),
    ).toBeInTheDocument();

    confirmSpy.mockRestore();
  });
});
