import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProjectDetail } from "@/features/projects/components/project-detail";
import { getPublicProjectBySlug } from "@/features/projects/server/public-repository";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type ProjectRouteProps = PageProps<"/projects/[slug]">;

export async function generateMetadata({
  params,
}: ProjectRouteProps): Promise<Metadata> {
  const { slug } = await params;
  const result = await getPublicProjectBySlug(slug);
  const project = result.status === "ready" ? result.project : null;

  return {
    title: project
      ? `${project.title} — Projects — HEROBRINE — THE LEGACY ARCHIVE`
      : "Project not found — HEROBRINE — THE LEGACY ARCHIVE",
    description: project?.summary,
    ...(project ? {
      alternates: { canonical: `/projects/${encodeURIComponent(slug)}` },
    } : {}),
  };
}

export default async function ProjectDetailPage({
  params,
}: ProjectRouteProps) {
  const { slug } = await params;
  const result = await getPublicProjectBySlug(slug);

  if (result.status !== "ready") {
    notFound();
  }

  return <ProjectDetail project={result.project} />;
}
