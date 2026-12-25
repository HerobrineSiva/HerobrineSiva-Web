import Link from "next/link";
import { ShimmerReveal } from "@/components/ui/shimmer-reveal";
import { ProjectVisual } from "@/features/projects/components/project-visual";
import type { Project } from "@/features/projects/types";

type ProjectCardProps = {
  project: Project;
};

export function ProjectCard({ project }: ProjectCardProps) {
  return (
    <ShimmerReveal revealKey={project.slug}>
      <article
        className={`project-card archive-surface${project.featured ? " project-card--featured" : ""}`}
        aria-labelledby={`project-${project.slug}-title`}
      >
        <ProjectVisual project={project} />
      <div className="project-card__content">
        <div className="project-card__meta-line">
          {project.featured && (
            <span className="project-card__featured">FEATURED</span>
          )}
          <span className="project-status">
            <span className="project-status__indicator" aria-hidden="true" />
            {project.status}
          </span>
        </div>
        <h2 className="project-card__title" id={`project-${project.slug}-title`}>
          {project.title}
        </h2>
        <p className="project-card__summary">{project.summary}</p>

        {project.categories.length > 0 && (
          <ul className="project-card__categories" aria-label="Project categories">
            {project.categories.map((category) => (
              <li key={category}>{category}</li>
            ))}
          </ul>
        )}

        {project.technologies.length > 0 && (
          <ul className="project-card__technologies" aria-label="Technologies">
            {project.technologies.map((technology) => (
              <li key={technology}>{technology}</li>
            ))}
          </ul>
        )}

        <dl className="project-card__details">
          <div>
            <dt>Year</dt>
            <dd>{project.year ?? "Not recorded"}</dd>
          </div>
        </dl>

        <div className="project-card__actions">
          <Link className="project-card__detail-link" href={`/projects/${project.slug}`}>
            View project
            <span aria-hidden="true">→</span>
          </Link>
          {project.sourceUrl && (
            <a href={project.sourceUrl} target="_blank" rel="noreferrer">
              GitHub
            </a>
          )}
          {project.demoUrl && (
            <a href={project.demoUrl} target="_blank" rel="noreferrer">
              Live demo
            </a>
          )}
        </div>
      </div>
      </article>
    </ShimmerReveal>
  );
}
