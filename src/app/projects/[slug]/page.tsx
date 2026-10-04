import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProjectDetail } from "@/features/projects/components/project-detail";
import { getProjectBySlug } from "@/features/projects/data/projects";

type ProjectRouteProps = PageProps<"/projects/[slug]">;

export async function generateMetadata({ params }: ProjectRouteProps): Promise<Metadata> {
  const { slug } = await params;
  const project = getProjectBySlug(slug);

  return {
    title: project
      ? `${project.title} — Projects — HEROBRINE — THE LEGACY ARCHIVE`
      : "Project not found — HEROBRINE — THE LEGACY ARCHIVE",
    description: project?.summary,
  };
}

export default async function ProjectDetailPage({
  params,
}: ProjectRouteProps) {
  const { slug } = await params;
  const project = getProjectBySlug(slug);

  if (!project) {
    notFound();
  }

  return <ProjectDetail project={project} />;
}