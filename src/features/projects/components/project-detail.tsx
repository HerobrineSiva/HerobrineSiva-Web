"use client";

import Image, { type ImageLoaderProps } from "next/image";
import Link from "next/link";
import { PageContainer } from "@/components/site-shell/page-container";
import { ProjectVisual } from "@/features/projects/components/project-visual";
import type { Project } from "@/features/projects/types";

type ProjectDetailProps = {
  project: Project;
};

function originalImageLoader({ src }: ImageLoaderProps) {
  return src;
}

export function ProjectDetail({ project }: ProjectDetailProps) {
  const galleryImages = project.images ?? [];
  const caseStudyEntries = [
    ["Challenge", project.caseStudy?.challenge],
    ["Approach", project.caseStudy?.approach],
    ["Outcome", project.caseStudy?.outcome],
    ["Lessons learned", project.caseStudy?.lessonsLearned],
  ].filter((entry): entry is [string, string] => Boolean(entry[1]));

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

          {project.technologies.length > 0 && (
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
          )}

          {galleryImages.length > 1 && (
            <section
              className="project-detail__section"
              aria-labelledby="project-gallery-title"
            >
              <p className="page-eyebrow">SCREENSHOTS</p>
              <h2 className="project-detail__section-title" id="project-gallery-title">
                Gallery
              </h2>
              <div className="hall-of-fame-gallery hall-of-fame-gallery--2">
                {galleryImages.map((image, index) => (
                  <figure className="hall-of-fame-gallery__image" key={image.url}>
                    <Image
                      alt={image.altText || `${project.title}, image ${index + 1}`}
                      fill
                      loader={originalImageLoader}
                      sizes="(max-width: 720px) 100vw, 48rem"
                      src={image.url}
                      unoptimized
                    />
                  </figure>
                ))}
              </div>
            </section>
          )}

          {caseStudyEntries.length > 0 && (
            <section
              className="project-detail__section"
              aria-labelledby="project-case-study-title"
            >
              <p className="page-eyebrow">CASE STUDY</p>
              <h2
                className="project-detail__section-title"
                id="project-case-study-title"
              >
                Notes & outcomes
              </h2>
              {caseStudyEntries.map(([label, text]) => (
                <div key={label}>
                  <h3>{label}</h3>
                  <p>{text}</p>
                </div>
              ))}
            </section>
          )}

          {(project.sourceUrl || project.demoUrl) && (
            <nav className="project-detail__links" aria-label="Project links">
              {project.sourceUrl && (
                <a href={project.sourceUrl} target="_blank" rel="noreferrer">
                  GitHub repository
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
