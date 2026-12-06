import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ProjectsPage from "@/app/projects/page";

const mocks = vi.hoisted(() => ({
  getPublicProjects: vi.fn(),
}));

vi.mock("next/image", () => ({
  default: () => null,
}));
vi.mock("next/link", () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("@/features/projects/server/public-repository", () => ({
  getPublicProjects: mocks.getPublicProjects,
}));

beforeEach(() => {
  mocks.getPublicProjects.mockReset();
});

describe("Public ProjectsPage", () => {
  it("renders featured and documented published projects with badges and links", async () => {
    mocks.getPublicProjects.mockResolvedValueOnce({
      status: "ready",
      projects: [
        {
          id: "1",
          slug: "flagship-build",
          title: "Flagship Build",
          summary: "Featured project summary",
          overview: "Detailed overview",
          technologies: ["Next.js", "PostgreSQL"],
          categories: ["Web"],
          status: "Complete",
          year: 2026,
          featured: true,
          imageSrc: "https://storage.example/flagship.png",
          imageAlt: "Flagship preview",
          sourceUrl: "https://github.com/herobrinesiva/flagship",
          demoUrl: "https://flagship.example.com",
        },
        {
          id: "2",
          slug: "cli-tool",
          title: "CLI Tool",
          summary: "Standard project summary",
          overview: "Tool overview",
          technologies: ["TypeScript"],
          categories: ["Learning"],
          status: "In progress",
          year: null,
          featured: false,
          imageSrc: "/Firefly_RemoveBackground.png",
          imageAlt: "CLI Tool preview",
        },
      ],
    });

    render(await ProjectsPage());

    expect(
      screen.getByRole("heading", { name: "Featured work" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Documented work" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Flagship Build")).toBeInTheDocument();
    expect(screen.getByText("CLI Tool")).toBeInTheDocument();
    expect(screen.getByText("Next.js")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "GitHub" })).toHaveAttribute(
      "href",
      "https://github.com/herobrinesiva/flagship",
    );
    expect(screen.getByRole("link", { name: "Live demo" })).toHaveAttribute(
      "href",
      "https://flagship.example.com",
    );
  });

  it("renders empty and unavailable states safely", async () => {
    mocks.getPublicProjects.mockResolvedValueOnce({
      status: "ready",
      projects: [],
    });
    const { rerender } = render(await ProjectsPage());
    expect(
      screen.getByRole("heading", { name: "No published projects yet." }),
    ).toBeInTheDocument();

    mocks.getPublicProjects.mockResolvedValueOnce({
      status: "unavailable",
    });
    rerender(await ProjectsPage());
    expect(
      screen.getByRole("heading", { name: "Projects are unavailable" }),
    ).toBeInTheDocument();
  });
});
