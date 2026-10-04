import type { Metadata } from "next";
import { PageContainer } from "@/components/site-shell/page-container";
import { ProjectCard } from "@/features/projects/components/project-card";
import { projects } from "@/features/projects/data/projects";

export const metadata: Metadata = {
  title: "Projects — HEROBRINE — THE LEGACY ARCHIVE",
  description:
    "A growing collection of things built, explored, and learned by HerobrineSiva.",
};

export default function ProjectsPage() {
  return (
    <main className="projects-page">
      <PageContainer>
        <header className="projects-header">
          <div className="projects-header__title-block">
            <p className="page-eyebrow">ARCHIVE / BUILD LOG</p>
            <h1 className="page-title">Projects</h1>
          </div>
          <p className="projects-header__intro">
            A growing collection of things built, explored, and learned. Each
            entry is documented as the work takes shape.
          </p>
        </header>
        <section aria-labelledby="projects-collection-title">
          <div className="projects-collection-heading">
            <h2 id="projects-collection-title">Documented work</h2>
            <p>More entries will be added when there is real work to share.</p>
          </div>
          <ul className="projects-list">
            {projects.map((project) => (
              <li key={project.slug}>
                <ProjectCard project={project} />
              </li>
            ))}
          </ul>
        </section>
      </PageContainer>
    </main>
  );
}