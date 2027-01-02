import type { Metadata } from "next";
import { PageContainer } from "@/components/site-shell/page-container";
import { ProjectCard } from "@/features/projects/components/project-card";
import { getPublicProjects } from "@/features/projects/server/public-repository";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Projects — HEROBRINE — THE LEGACY ARCHIVE",
  alternates: { canonical: "/projects" },
  description:
    "A growing collection of things built, explored, and learned by HerobrineSiva.",
};

export default async function ProjectsPage() {
  const result = await getPublicProjects();

  const featuredProjects =
    result.status === "ready"
      ? result.projects.filter((project) => project.featured)
      : [];
  const otherProjects =
    result.status === "ready"
      ? result.projects.filter((project) => !project.featured)
      : [];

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
            published entry reflects real work and verified progress.
          </p>
        </header>

        {result.status !== "ready" ? (
          <section className="hall-of-fame-state" role="alert">
            <p className="page-eyebrow">ARCHIVE / PROJECTS</p>
            <h2>Projects are unavailable</h2>
            <p>
              {result.status === "unavailable"
                ? "The public projects archive is not configured in this environment."
                : result.status === "migration_missing"
                  ? "The Projects database schema is not installed yet."
                  : "Projects could not be loaded right now. Please try again later."}
            </p>
          </section>
        ) : result.projects.length === 0 ? (
          <section className="hall-of-fame-state">
            <span aria-hidden="true" className="hall-of-fame-state__mark">✦</span>
            <h2>No published projects yet.</h2>
            <p>
              New builds will appear here once they are published from the
              archive studio.
            </p>
          </section>
        ) : (
          <>
            {featuredProjects.length > 0 && (
              <section aria-labelledby="projects-featured-title">
                <div className="projects-collection-heading">
                  <h2 id="projects-featured-title">Featured work</h2>
                  <p>Highlighted builds and flagship systems.</p>
                </div>
                <ul className="projects-list">
                  {featuredProjects.map((project) => (
                    <li key={project.slug}>
                      <ProjectCard project={project} />
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {(otherProjects.length > 0 || featuredProjects.length === 0) && (
              <section aria-labelledby="projects-collection-title">
                <div className="projects-collection-heading">
                  <h2 id="projects-collection-title">Documented work</h2>
                  <p>Published projects ordered by priority and release.</p>
                </div>
                <ul className="projects-list">
                  {(featuredProjects.length > 0
                    ? otherProjects
                    : result.projects
                  ).map((project) => (
                    <li key={project.slug}>
                      <ProjectCard project={project} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </PageContainer>
    </main>
  );
}
