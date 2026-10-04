export type ProjectCategory = "Web" | "Learning" | "Other";

export type ProjectStatus = "In progress" | "Complete" | "On hold";

export type Project = {
  slug: string;
  title: string;
  summary: string;
  overview: string;
  technologies: readonly string[];
  categories: readonly ProjectCategory[];
  status: ProjectStatus;
  year: number | null;
  featured: boolean;
  imageSrc: string;
  imageAlt: string;
  sourceUrl?: string;
  demoUrl?: string;
};