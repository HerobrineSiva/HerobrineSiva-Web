import Image from "next/image";
import type { Project } from "@/features/projects/types";

type ProjectVisualProps = {
  project: Project;
};

export function ProjectVisual({ project }: ProjectVisualProps) {
  return (
    <div className="project-visual">
      <span className="project-visual__index" aria-hidden="true">
        ARCHIVE / PROJECT
      </span>
      <div className="project-visual__emblem">
        <span className="project-visual__orbit" aria-hidden="true" />
        <Image
          className="project-visual__image"
          src={project.imageSrc}
          alt={project.imageAlt}
          width={231}
          height={153}
          sizes="(max-width: 760px) 80vw, 38vw"
          loading="eager"
        />
      </div>
      <span className="project-visual__identity">HerobrineSiva</span>
    </div>
  );
}