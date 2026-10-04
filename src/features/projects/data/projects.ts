import type { Project } from "@/features/projects/types";

export const projects = [
  {
    slug: "legacy-archive",
    title: "HEROBRINE - THE LEGACY ARCHIVE",
    summary:
      "A personal digital archive for documenting a learning and developer journey.",
    overview:
      "This site is being built as a personal digital archive. The current work establishes its responsive frontend, profile, and project collection; details will grow alongside verified work.",
    technologies: ["Next.js", "React", "TypeScript", "Tailwind CSS"],
    categories: ["Web", "Learning"],
    status: "In progress",
    year: null,
    featured: true,
    imageSrc: "/Firefly_RemoveBackground.png",
    imageAlt: "HerobrineSiva logo",
  },
] satisfies readonly Project[];

export function getProjectBySlug(slug: string) {
  return projects.find((project) => project.slug === slug);
}