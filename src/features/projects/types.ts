export type ProjectCategory = "Web" | "Learning" | "Other";
export type ProjectCategoryKey = "web" | "learning" | "other";

export type ProjectStatus = "In progress" | "Complete" | "On hold";
export type ProjectStatusKey = "in_progress" | "complete" | "on_hold";

export type ProjectVisibility = "private" | "unlisted" | "public";
export type ProjectPublicationState = "draft" | "published" | "archived";

export type ProjectImage = {
  url: string;
  altText: string;
  purpose: string;
};

export type ProjectCaseStudy = {
  challenge: string | null;
  approach: string | null;
  outcome: string | null;
  lessonsLearned: string | null;
};

export type Project = {
  id?: string;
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
  images?: readonly ProjectImage[];
  caseStudy?: ProjectCaseStudy | null;
  sourceUrl?: string;
  demoUrl?: string;
};
