import Link from "next/link";
import { PageContainer } from "@/components/site-shell/page-container";
import { ProjectVisual } from "@/features/projects/components/project-visual";
import type { Project } from "@/features/projects/types";

type ProjectDetailProps = {
  project: Project;
};

export function ProjectDetail({ project }: ProjectDetailProps) {
  return (
    <main className="project-detail-page">
      <PageContainer>
        <Link className="project-back-link" href="/projects">
          <span aria-hidden="true">←</span> All projects
        </Link>
        <article className="project-detail">
          <ProjectVisual project={project} />
          <div className="project-detail__content">
            <p className="page-eyebrow">PROJECT / {project.status.toUpperCase()}</p>
            <h1 className="page-title">{project.title}</h1>
            <p className="project-detail__summary">{project.summary}</p>
            <dl className="project-detail__facts">
              <div>
                <dt>Status</dt>
                <dd>{project.status}</dd>
              </div>
              <div>
                <dt>Year</dt>
                <dd>{project.year ?? "Not recorded"}</dd>
              </div>
            </dl>
          </div>
          <section
            className="project-detail__section"
            aria-labelledby="project-overview-title"
          >
            <p className="page-eyebrow">PROJECT NOTES</p>
            <h2 className="project-detail__section-title" id="project-overview-title">
              Overview
            </h2>
            <p>{project.overview}</p>
          </section>
          <section
            className="project-detail__section"
            aria-labelledby="project-stack-title"
          >
            <p className="page-eyebrow">TOOLS USED</p>
            <h2 className="project-detail__section-title" id="project-stack-title">
              Technologies
            </h2>
            <ul className="project-card__technologies">
              {project.technologies.map((technology) => (
                <li key={technology}>{technology}</li>
              ))}
            </ul>
          </section>
          {(project.sourceUrl || project.demoUrl) && (
            <nav className="project-detail__links" aria-label="Project links">
              {project.sourceUrl && (
                <a href={project.sourceUrl} target="_blank" rel="noreferrer">
                  Source code
                </a>
              )}
              {project.demoUrl && (
                <a href={project.demoUrl} target="_blank" rel="noreferrer">
                  Live demo
                </a>
              )}
            </nav>
          )}
        </article>
      </PageContainer>
    </main>
  );
}